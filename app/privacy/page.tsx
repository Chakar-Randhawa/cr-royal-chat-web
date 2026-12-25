export const metadata = { title: "Privacy Policy — CR Royal Chat" };

export default function Page() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-12 text-sm leading-6">
      <h1 className="text-2xl font-semibold">Privacy Policy</h1>
      <p className="text-muted-foreground">Draft — needs legal review before launch.</p>
      <p>We store your email, profile, and the messages and files you send.</p>
      <p>Only messages sent in Secret Chat are end-to-end encrypted. Other messages are readable by the server.</p>
      <p>Providers used to run the service include Supabase, Ably, GIPHY, a geolocation service and, if Business Mode is on, an AI provider.</p>
    </main>
  );
}
