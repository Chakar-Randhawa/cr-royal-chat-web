"use client";

import { useState } from "react";
import { useGroupCall } from "@/hooks/use-group-call";
import { Button } from "@/components/ui/button";

function Tile({ stream, muted }: { stream: MediaStream; muted?: boolean }) {
  return (
    <video
      ref={(el) => {
        if (el && el.srcObject !== stream) el.srcObject = stream;
      }}
      autoPlay
      playsInline
      muted={muted}
      className="aspect-video w-full rounded-lg bg-black object-cover"
    />
  );
}

export function GroupCall({ groupId, onStarted }: { groupId: string; onStarted: () => void }) {
  const { localStream, remotes, error, joining, join, leave } = useGroupCall(groupId);
  const [micOff, setMicOff] = useState(false);

  async function start(video: boolean) {
    setMicOff(false);
    await join(video);
  }

  function toggleMic() {
    localStream?.getAudioTracks().forEach((t) => (t.enabled = micOff));
    setMicOff(!micOff);
  }

  return (
    <section aria-label="Group call" className="border-b border-border p-2 text-sm">
      {localStream ? (
        <>
          <div className="grid max-h-[45vh] grid-cols-2 gap-2 overflow-y-auto">
            <Tile stream={localStream} muted />
            {Object.entries(remotes).map(([id, stream]) => <Tile key={id} stream={stream} />)}
          </div>
          <div className="mt-2 flex justify-center gap-2">
            <Button size="sm" variant="outline" aria-pressed={micOff} onClick={toggleMic}>{micOff ? "Unmute mic" : "Mute mic"}</Button>
            <Button size="sm" variant="outline" onClick={onStarted}>Notify group</Button>
            <Button size="sm" variant="destructive" onClick={leave}>Leave call</Button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" disabled={joining} onClick={() => void start(false)}>Join voice call</Button>
          <Button size="sm" variant="ghost" disabled={joining} onClick={() => void start(true)}>Join video call</Button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </section>
  );
}
