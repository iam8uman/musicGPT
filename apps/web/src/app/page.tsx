import { PromptStudio } from "@/components/PromptStudio";

export default function HomePage() {
  return (
    <main className="relative mx-auto min-h-screen max-w-5xl px-4 pb-24 pt-10 sm:px-8 sm:pt-14">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-volt/10 to-transparent blur-3xl" />
      <PromptStudio />
    </main>
  );
}
