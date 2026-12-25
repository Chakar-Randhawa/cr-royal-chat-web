"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getRtcConfig } from "@/lib/webrtc-config";

/** Direct (mesh) connections: each person uploads to everyone else, so keep it small. */
export const MAX_GROUP_CALL = 4;

interface Signal {
  from: string;
  to: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
interface Peer {
  pc: RTCPeerConnection;
  queue: Promise<void>;
  candidates: RTCIceCandidateInit[];
}

export function useGroupCall(groupId: string) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotes, setRemotes] = useState<Record<string, MediaStream>>({});
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const attemptRef = useRef(0);

  const leave = useCallback(() => {
    attemptRef.current += 1; // cancels a join still waiting for permission
    cleanupRef.current?.();
    cleanupRef.current = null;
    setLocalStream(null);
    setRemotes({});
    setJoining(false);
  }, []);

  useEffect(() => leave, [leave]);

  const join = useCallback(
    async (video: boolean) => {
      leave();
      const attempt = attemptRef.current;
      setError("");
      setJoining(true);
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
      } catch {
        setJoining(false);
        return setError("Microphone or camera access was not allowed.");
      }
      if (attempt !== attemptRef.current) return stream.getTracks().forEach((t) => t.stop());

      const supabase = createClient();
      await supabase.realtime.setAuth((await supabase.auth.getSession()).data.session?.access_token ?? null);
      if (attempt !== attemptRef.current) return stream.getTracks().forEach((t) => t.stop());

      const myId = crypto.randomUUID();
      const joinedAt = Date.now();
      const peers = new Map<string, Peer>();
      const channel = supabase.channel(`groupcall:${groupId}`, {
        config: { private: true, presence: { key: myId } },
      });
      const send = (to: string, data: Partial<Signal>) =>
        void channel.send({ type: "broadcast", event: "signal", payload: { from: myId, to, ...data } });

      function drop(id: string) {
        peers.get(id)?.pc.close();
        peers.delete(id);
        setRemotes(({ [id]: _gone, ...rest }) => rest);
      }

      function peerFor(id: string): Peer {
        const existing = peers.get(id);
        if (existing) return existing;
        const pc = new RTCPeerConnection(getRtcConfig());
        const peer: Peer = { pc, queue: Promise.resolve(), candidates: [] };
        peers.set(id, peer);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        pc.onicecandidate = (e) => e.candidate && send(id, { candidate: e.candidate.toJSON() });
        pc.ontrack = (e) => {
          const remote = e.streams[0];
          if (remote) setRemotes((prev) => ({ ...prev, [id]: remote }));
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed") {
            setError("Could not connect to one participant. A TURN server may be needed.");
          }
        };
        return peer;
      }

      // One signal at a time per peer, so an ICE candidate cannot overtake its offer.
      function enqueue(peer: Peer, task: () => Promise<void>) {
        peer.queue = peer.queue.then(task).catch(() => {});
      }

      channel
        .on("broadcast", { event: "signal" }, ({ payload }) => {
          const { from, to, description, candidate } = payload as Signal;
          if (to !== myId) return;
          const peer = peerFor(from);
          enqueue(peer, async () => {
            if (description) {
              await peer.pc.setRemoteDescription(description);
              for (const c of peer.candidates.splice(0)) await peer.pc.addIceCandidate(c);
              if (description.type === "offer") {
                await peer.pc.setLocalDescription(await peer.pc.createAnswer());
                send(from, { description: peer.pc.localDescription!.toJSON() });
              }
            } else if (candidate) {
              if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(candidate);
              else peer.candidates.push(candidate);
            }
          });
        })
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ joinedAt: number }>();
          const order = Object.keys(state).sort(
            (a, b) => (state[a]?.[0]?.joinedAt ?? 0) - (state[b]?.[0]?.joinedAt ?? 0) || a.localeCompare(b)
          );
          if (order.indexOf(myId) >= MAX_GROUP_CALL) {
            leave();
            return setError(`This call is full (${MAX_GROUP_CALL} people).`);
          }
          const active = order.slice(0, MAX_GROUP_CALL);
          for (const id of [...peers.keys()]) if (!active.includes(id)) drop(id);
          for (const id of active) {
            // The smaller id makes the offer, so both sides never offer at once.
            if (id === myId || peers.has(id) || myId > id) continue;
            const peer = peerFor(id);
            enqueue(peer, async () => {
              await peer.pc.setLocalDescription(await peer.pc.createOffer());
              send(id, { description: peer.pc.localDescription!.toJSON() });
            });
          }
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void channel.track({ joinedAt });
          if (status === "CHANNEL_ERROR") {
            leave();
            setError("Could not join the call.");
          }
        });

      cleanupRef.current = () => {
        for (const peer of peers.values()) peer.pc.close();
        peers.clear();
        stream.getTracks().forEach((t) => t.stop());
        void supabase.removeChannel(channel);
      };
      setLocalStream(stream);
      setJoining(false);
    },
    [groupId, leave]
  );

  return { localStream, remotes, error, joining, join, leave };
}
