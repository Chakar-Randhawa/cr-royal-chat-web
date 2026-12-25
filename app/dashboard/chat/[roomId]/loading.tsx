import { ConversationSkeleton } from "@/components/skeletons/skeletons";

// Shown instantly while the room is fetched, instead of a blank pane.
export default function ConversationLoading() {
  return <ConversationSkeleton />;
}
