import { createClient } from "@/lib/supabase/client";
import type { MessageMedia } from "@/lib/chat-types";
import type { VoiceRecording } from "@/hooks/use-voice-recorder";

/** Uploads a recording and returns its message media, or null if the upload failed. */
export async function uploadVoiceNote(selfUserId: string, recording: VoiceRecording): Promise<MessageMedia | null> {
      const supabase = createClient();
      const extension = recording.mimeType.includes("ogg") ? "ogg" : "webm";
      const path = `${selfUserId}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("chat-attachments")
        .upload(path, recording.blob, { contentType: recording.mimeType, upsert: false });

      if (uploadError) return null;

      const { data: publicUrlData } = supabase.storage.from("chat-attachments").getPublicUrl(path);

      return {
          url: publicUrlData.publicUrl,
          type: recording.mimeType,
          size: recording.blob.size,
          waveform: recording.waveform,
          durationSeconds: recording.durationSeconds,
        };
}
