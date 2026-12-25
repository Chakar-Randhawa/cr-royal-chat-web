import { ProfileAvatar } from "@/components/profile/avatar";
import { cn } from "@/lib/utils";

/** Avatar wrapped in the gradient ring that marks an unseen story. */
export function StoryRing({
  hasUnseen,
  username,
  avatarColor,
}: {
  hasUnseen: boolean;
  username: string;
  avatarColor: string;
}) {
  return (
    <div
      className={cn(
        "rounded-full p-[2px]",
        hasUnseen ? "bg-gradient-to-tr from-primary to-pink-500" : "bg-border"
      )}
    >
      <div className="rounded-full bg-background p-[2px]">
        <ProfileAvatar username={username} color={avatarColor} size="md" />
      </div>
    </div>
  );
}
