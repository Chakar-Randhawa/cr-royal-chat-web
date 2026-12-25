"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { PollComposerDialog } from "@/components/chat/poll-composer-dialog";
import { createClient } from "@/lib/supabase/client";
import type { usePolls } from "@/hooks/use-polls";
import { useAttachmentUpload } from "@/hooks/use-attachment-upload";
import { uploadVoiceNote } from "@/lib/voice-upload";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MessageBubble } from "@/components/chat/message-bubble";
import { MessageInput } from "@/components/chat/message-input";
import { DeleteMessageDialog } from "@/components/chat/delete-message-dialog";
import { canDeleteMessage, canEditMessage } from "@/lib/message-actions";
import type { ReactionEmoji, ReactionSummary } from "@/hooks/use-message-reactions";
import { useThreadMessages } from "@/hooks/use-thread-messages";
import type { ChatMessage } from "@/lib/chat-types";

interface ThreadSidebarProps {
  roomId: string;
  selfUserId: string;
  rootMessage: ChatMessage | null;
  onClose: () => void;
  polls: ReturnType<typeof usePolls>;
  otherUsername: string;
  getReactions: (messageId: string) => ReactionSummary[];
  onToggleReaction: (messageId: string, emoji: ReactionEmoji) => void;
}

export function ThreadSidebar({ roomId, selfUserId, rootMessage, onClose, ...rest }: ThreadSidebarProps) {
  return (
    <Sheet open={rootMessage !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="p-0">
        {rootMessage && (
          <ThreadSidebarBody roomId={roomId} selfUserId={selfUserId} rootMessage={rootMessage} {...rest} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function ThreadSidebarBody({
  roomId,
  selfUserId,
  rootMessage,
  otherUsername,
  getReactions,
  onToggleReaction,
  polls,
}: {
  rootMessage: ChatMessage;
} & Pick<ThreadSidebarProps, "roomId" | "selfUserId" | "otherUsername" | "getReactions" | "onToggleReaction" | "polls">) {
  const [pollOpen, setPollOpen] = useState(false);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { attachment, startUpload, clearAttachment } = useAttachmentUpload(selfUserId);
  const { replies, isLoading, sendReply, editReply, deleteReply } = useThreadMessages(roomId, rootMessage.id, selfUserId);

  const { loadPoll } = polls;
  const pollIds = replies.flatMap((r) => (r.pollId ? [r.pollId] : [])).join(",");
  useEffect(() => {
    if (pollIds) pollIds.split(",").forEach((id) => void loadPoll(id));
  }, [pollIds, loadPoll]);

  async function createThreadPoll(question: string, options: string[]) {
    const pollId = await polls.createPoll(question, options);
    const { error } = pollId
      ? await createClient().from("messages").insert({ room_id: roomId, sender_id: selfUserId, content: "", parent_id: rootMessage.id, poll_id: pollId })
      : { error: true };
    setActionError(error ? "Could not create the poll." : null);
  }

  return (
    <div className="flex h-full flex-col">
      <SheetHeader>
        <SheetTitle>Thread</SheetTitle>
      </SheetHeader>

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {/* The root message, pinned at the top, not part of the
            scrolling reply list. */}
        <div className="border-b border-border pb-4">
          <MessageBubble message={rootMessage} isOwn={rootMessage.senderId === selfUserId} />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : replies.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No replies yet — start the thread.
          </p>
        ) : (
          replies.map((reply) => (
            <MessageBubble
              key={reply.id}
              message={reply}
              isOwn={reply.senderId === selfUserId}
              reactions={getReactions(reply.id)}
              poll={reply.pollId ? polls.polls[reply.pollId] : undefined}
              onVotePoll={(option) => reply.pollId && void polls.vote(reply.pollId, option)}
              onToggleReaction={(emoji) => onToggleReaction(reply.id, emoji)}
              onEdit={setEditing}
              canEdit={canEditMessage(reply, selfUserId)}
              onDelete={setDeleting}
              canDelete={canDeleteMessage(reply, selfUserId)}
            />
          ))
        )}
      </div>

      {actionError && <p role="alert" className="px-4 py-1 text-xs text-destructive">{actionError}</p>}
      <button type="button" onClick={() => setPollOpen(true)} className="self-start px-4 py-1 text-xs underline">Create poll</button>
      <PollComposerDialog open={pollOpen} onOpenChange={setPollOpen} onCreate={createThreadPoll} />
      <MessageInput
        onSend={(content, media) => {
          void sendReply(content, media);
          if (media) clearAttachment();
        }}
        attachment={attachment}
        onAttachFile={(file) => void startUpload(file)}
        onClearAttachment={clearAttachment}
        onSendVoiceNote={async (recording) => {
          const media = await uploadVoiceNote(selfUserId, recording);
          if (media) await sendReply("", media);
          else setActionError("Voice note could not be uploaded.");
        }}
        onTyping={() => {}}
        editing={editing ? { messageId: editing.id, initialText: editing.content, snippet: editing.content } : null}
        onCancelEdit={() => setEditing(null)}
        onSaveEdit={async (text) => {
          if (!editing) return false;
          const result = await editReply(editing.id, text);
          setActionError(result.error ?? null);
          if (result.ok) setEditing(null);
          return result.ok;
        }}
      />
      <DeleteMessageDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        otherUsername={otherUsername}
        isDeleting={isDeleting}
        onConfirm={async () => {
          if (!deleting) return;
          setIsDeleting(true);
          const result = await deleteReply(deleting.id);
          setActionError(result.error ?? null);
          setIsDeleting(false);
          setDeleting(null);
        }}
      />
    </div>
  );
}
