"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ChangeEvent } from "react";
import { Check, Loader2, Lock, Paperclip, Send, Smile, Timer, Unlock, X } from "lucide-react";
import { wrapSelection } from "@/lib/format-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ComposerContextBar } from "@/components/chat/composer-context-bar";
import { QuickReplyPopover } from "@/components/chat/quick-reply-popover";
import { StickerGifPicker } from "@/components/chat/sticker-gif-picker";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useChatPreferences } from "@/hooks/use-chat-preferences";
import { shouldSendOnKey } from "@/lib/chat-preferences";
import { VoiceRecorderButton } from "@/components/chat/voice-recorder-button";
import { useQuickReplies, filterQuickReplies, type QuickReply } from "@/hooks/use-quick-replies";
import type { PendingAttachment } from "@/hooks/use-attachment-upload";
import type { SecretChatStatus } from "@/hooks/use-secret-chat";
import type { VoiceRecording } from "@/hooks/use-voice-recorder";
import { MESSAGE_MAX_LENGTH, SELF_DESTRUCT_OPTIONS_SECONDS, type MessageMedia } from "@/lib/chat-types";
import { cn } from "@/lib/utils";

interface SecretModeControl {
  status: SecretChatStatus;
  onToggle: () => void;
}

interface SelfDestructControl {
  seconds: number | null;
  onChange: (seconds: number | null) => void;
}

interface MessageInputProps {
  onSend: (content: string, media?: MessageMedia) => void;
  onTyping: () => void;
  disabled?: boolean;
  attachment?: PendingAttachment | null;
  onAttachFile?: (file: File) => void;
  onClearAttachment?: () => void;
  secretMode?: SecretModeControl;
  selfDestruct?: SelfDestructControl;
  onSendVoiceNote?: (recording: VoiceRecording) => void;
  /** Quoting an earlier message: shows the "Replying to…" bar above the text box. */
  replyingTo?: { messageId: string; label: string; snippet: string } | null;
  onCancelReply?: () => void;
  /** Editing one of your own messages: the box is pre-filled and Send becomes Save. */
  editing?: { messageId: string; initialText: string; snippet: string } | null;
  /** Resolve `true` once saved (the box is then cleared); `false` keeps the text for another try. */
  onSaveEdit?: (text: string) => Promise<boolean>;
  onCancelEdit?: () => void;
}

/** Detects a "/trigger" token at the very start of the composer's
 * current content (quick replies are a message-starting shortcut, not
 * an inline mid-sentence one — matches the Slack/Discord convention). */
function detectQuickReplyQuery(value: string): string | null {
  const match = value.match(/^\/([a-zA-Z0-9_-]*)$/);
  return match ? match[1] ?? "" : null;
}

function AttachmentPreview({
  attachment,
  onClear,
}: {
  attachment: PendingAttachment;
  onClear: () => void;
}) {
  const isImage = attachment.media?.type.startsWith("image/") ?? attachment.fileName.match(/\.(png|jpe?g|webp|gif)$/i);
  const isBusy = attachment.status === "compressing" || attachment.status === "uploading";

  return (
    <div className="mx-3 mb-2 flex items-center gap-2.5 rounded-lg border border-border bg-secondary px-2.5 py-2">
      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-black/20">
        {isImage && (
          // eslint-disable-next-line @next/next/no-img-element -- local blob: preview URL, not a remote/Storage asset
          <img src={attachment.previewUrl} alt="" className="h-full w-full object-cover" />
        )}
        {isBusy && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{attachment.fileName}</p>
        <p className="text-[11px] text-muted-foreground">
          {attachment.status === "compressing" && "Compressing…"}
          {attachment.status === "uploading" && "Uploading…"}
          {attachment.status === "ready" && "Ready to send"}
          {attachment.status === "error" && (
            <span className="text-destructive">{attachment.errorMessage}</span>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onClear}
        className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground"
        aria-label="Remove attachment"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function formatSelfDestructLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${seconds / 60}m`;
  if (seconds < 86_400) return `${seconds / 3600}h`;
  return `${seconds / 86_400}d`;
}

export function MessageInput({
  onSend,
  onTyping,
  disabled,
  attachment,
  onAttachFile,
  onClearAttachment,
  secretMode,
  selfDestruct,
  onSendVoiceNote,
  replyingTo,
  onCancelReply,
  editing,
  onSaveEdit,
  onCancelEdit,
}: MessageInputProps) {
  const [value, setValue] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  function applyFormat(marker: string) {
    const el = textareaRef.current;
    if (!el) return;
    const next = wrapSelection(value, el.selectionStart, el.selectionEnd, marker);
    if (next.value.length > MESSAGE_MAX_LENGTH) return;
    setValue(next.value);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.start, next.end);
    });
  }
  const [pickerOpen, setPickerOpen] = useState(false);
  // The row of buttons leaves a phone-width text box very little room, so the
  // placeholder must be short there or it wraps into unreadable fragments.
  const isNarrow = useMediaQuery("(max-width: 480px)");
  const [{ enterToSend }] = useChatPreferences();
  const pickerButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditingRef = useRef(false);
  const { quickReplies } = useQuickReplies();
  const isEditing = Boolean(editing);
  const editingMessageId = editing?.messageId;
  const replyingToMessageId = replyingTo?.messageId;
  // Read through a ref so a change to the original text while the user
  // is typing (say, an edit from another tab) never overwrites their draft.
  const editingInitialTextRef = useRef("");
  editingInitialTextRef.current = editing?.initialText ?? "";

  // Entering edit mode pre-fills the box with the message's text; leaving
  // it (saved or cancelled) clears that text again so it is never
  // accidentally sent as a brand-new message.
  useEffect(() => {
    if (editingMessageId !== undefined) {
      wasEditingRef.current = true;
      setValue(editingInitialTextRef.current);
      setActiveIndex(0);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setValue("");
    }
  }, [editingMessageId]);

  useEffect(() => {
    if (replyingToMessageId) requestAnimationFrame(() => textareaRef.current?.focus());
  }, [replyingToMessageId]);

  const quickReplyQuery = isEditing ? null : detectQuickReplyQuery(value);
  const matches = useMemo(
    () => (quickReplyQuery !== null ? filterQuickReplies(quickReplies, quickReplyQuery) : []),
    [quickReplyQuery, quickReplies]
  );
  const popoverOpen = quickReplyQuery !== null && matches.length > 0;

  const attachmentBlocksSend = attachment != null && attachment.status !== "ready" && attachment.status !== "error";

  function applyQuickReply(reply: QuickReply) {
    setValue(reply.responseText);
    setActiveIndex(0);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function handlePickMedia(media: MessageMedia) {
    setPickerOpen(false);
    onSend("", media);
  }

  async function handleSaveEdit() {
    const trimmed = value.trim();
    if (!onSaveEdit || isSavingEdit || !trimmed) return;
    setIsSavingEdit(true);
    try {
      await onSaveEdit(trimmed);
    } finally {
      setIsSavingEdit(false);
    }
  }

  function handleSend() {
    if (isEditing) {
      void handleSaveEdit();
      return;
    }
    const trimmed = value.trim();
    if (attachmentBlocksSend) return;
    if (!trimmed && !(attachment?.status === "ready" && attachment.media)) return;

    onSend(trimmed, attachment?.status === "ready" ? attachment.media ?? undefined : undefined);
    setValue("");
    setActiveIndex(0);
    onClearAttachment?.();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (popoverOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % matches.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + matches.length) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = matches[activeIndex];
        if (chosen) applyQuickReply(chosen);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setValue("");
        return;
      }
    }

    if (e.key === "Escape") {
      if (isEditing && onCancelEdit) {
        e.preventDefault();
        onCancelEdit();
        return;
      }
      if (replyingTo && onCancelReply) {
        e.preventDefault();
        onCancelReply();
        return;
      }
    }

    if (shouldSendOnKey(e.nativeEvent, enterToSend)) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && onAttachFile) onAttachFile(file);
    e.target.value = "";
  }

  return (
    <div className="border-t border-border bg-card pt-2">
      {popoverOpen && (
        <QuickReplyPopover matches={matches} activeIndex={activeIndex} onSelect={applyQuickReply} />
      )}

      {editing && onCancelEdit ? (
        <ComposerContextBar mode="edit" snippet={editing.snippet} onCancel={onCancelEdit} />
      ) : (
        replyingTo &&
        onCancelReply && (
          <ComposerContextBar mode="reply" label={replyingTo.label} snippet={replyingTo.snippet} onCancel={onCancelReply} />
        )
      )}

      {attachment && onClearAttachment && !isEditing && (
        <AttachmentPreview attachment={attachment} onClear={onClearAttachment} />
      )}

      {pickerOpen && !isEditing && (
        <StickerGifPicker
          onPick={handlePickMedia}
          onClose={() => setPickerOpen(false)}
          anchorRef={pickerButtonRef}
        />
      )}

      {(secretMode?.status === "handshaking" || secretMode?.status === "failed") && (
        <div
          className={cn(
            "mx-3 mb-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs",
            secretMode.status === "handshaking"
              ? "bg-emerald-500/10 text-emerald-400"
              : "bg-destructive/10 text-destructive"
          )}
        >
          {secretMode.status === "handshaking" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Establishing secure session…
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              Couldn&rsquo;t establish a secure session. Try disabling and re-enabling Secret Mode.
            </>
          )}
        </div>
      )}

      <div className="flex items-end gap-2 p-3 pt-0 max-[480px]:gap-1.5 max-[480px]:px-2">
        {isRecordingVoice && onSendVoiceNote && !isEditing ? (
          <VoiceRecorderButton
            onRecorded={onSendVoiceNote}
            onRecordingStateChange={setIsRecordingVoice}
            disabled={disabled}
          />
        ) : (
          <>
            {onAttachFile && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileInputChange}
                  accept="image/*,video/*,application/pdf"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={disabled || isEditing}
                  aria-label="Attach file"
                  className="shrink-0 px-3"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              </>
            )}

            {secretMode && (
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={secretMode.onToggle}
                disabled={disabled || isEditing}
                aria-label={secretMode.status !== "inactive" ? "Disable Secret Mode" : "Enable Secret Mode"}
                title={secretMode.status !== "inactive" ? "Secret Mode on — end-to-end encrypted" : "Enable Secret Mode"}
                className={cn(
                  "shrink-0 px-3",
                  secretMode.status === "ready" && "border-emerald-400/50 bg-emerald-400/10 text-emerald-400"
                )}
              >
                {secretMode.status !== "inactive" ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
              </Button>
            )}

            {selfDestruct && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="default"
                    disabled={disabled || isEditing}
                    aria-label="Self-destruct timer"
                    title={selfDestruct.seconds ? `Disappears ${formatSelfDestructLabel(selfDestruct.seconds)} after being read` : "Set a self-destruct timer"}
                    className={cn(
                      "shrink-0 gap-1 px-3",
                      selfDestruct.seconds && "border-primary/50 bg-primary/10 text-primary"
                    )}
                  >
                    <Timer className="h-4 w-4" />
                    {selfDestruct.seconds && (
                      <span className="text-xs">{formatSelfDestructLabel(selfDestruct.seconds)}</span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={() => selfDestruct.onChange(null)}>
                    Off
                  </DropdownMenuItem>
                  {SELF_DESTRUCT_OPTIONS_SECONDS.map((seconds) => (
                    <DropdownMenuItem key={seconds} onSelect={() => selfDestruct.onChange(seconds)}>
                      Disappear {formatSelfDestructLabel(seconds)} after read
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <div className="relative min-w-0 flex-1">
            <div role="toolbar" aria-label="Text formatting" className="mb-1 flex gap-1 text-xs text-muted-foreground">
              {([["Bold", "**", "B"], ["Italic", "*", "I"], ["Code", "`", "</>"]] as const).map(([label, marker, icon]) => (
                <button key={label} type="button" aria-label={label} title={label} disabled={disabled || isSavingEdit} onClick={() => applyFormat(marker)} className="rounded px-2 py-0.5 font-semibold hover:bg-muted">
                  {icon}
                </button>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setActiveIndex(0);
                onTyping();
              }}
              onKeyDown={handleKeyDown}
              disabled={disabled || isSavingEdit}
              rows={1}
              maxLength={MESSAGE_MAX_LENGTH}
              placeholder={
                isEditing
                  ? isNarrow
                    ? "Edit message"
                    : "Edit your message…"
                  : secretMode?.status === "ready"
                  ? isNarrow
                    ? "Encrypted"
                    : "Encrypted message… (try /shortcut)"
                  : isNarrow
                  ? "Message"
                  : "Type a message… (try /shortcut)"
              }
              className="max-h-32 w-full resize-none rounded-lg border border-input bg-secondary py-2.5 pl-4 pr-11 text-sm max-[480px]:pr-9 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            />
              <button
                ref={pickerButtonRef}
                type="button"
                onClick={() => setPickerOpen((open) => !open)}
                disabled={disabled || isEditing}
                aria-label="Stickers and GIFs"
                aria-expanded={pickerOpen}
                className="absolute bottom-1.5 right-1.5 flex h-8 w-8 max-[480px]:right-1 max-[480px]:h-7 max-[480px]:w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground disabled:opacity-40"
              >
                <Smile className="h-5 w-5" />
              </button>
            </div>

            {onSendVoiceNote && !value.trim() && !attachment && !isEditing && (
              <VoiceRecorderButton
                onRecorded={onSendVoiceNote}
                onRecordingStateChange={setIsRecordingVoice}
                disabled={disabled}
              />
            )}

            <Button
              type="button"
              size="default"
              onClick={handleSend}
              disabled={
                disabled ||
                isSavingEdit ||
                (isEditing
                  ? !value.trim()
                  : attachmentBlocksSend || (!value.trim() && attachment?.status !== "ready"))
              }
              aria-label={isEditing ? "Save edit" : "Send message"}
              className={cn("shrink-0 max-[480px]:px-3")}
            >
              {isSavingEdit ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isEditing ? (
                <Check className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
