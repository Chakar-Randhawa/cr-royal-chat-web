import { ChatsIllustration } from "@/components/illustrations/illustrations";
import { EmptyDetail } from "@/components/shell/empty-detail";

export default function ChatIndexPage() {
  return (
    <EmptyDetail
      illustration={<ChatsIllustration />}
      title="Select a conversation"
      description="Pick a chat from the list, or start a new one with the New chat button."
    />
  );
}
