import type { Metadata } from "next";
import { Reader } from "@/components/Reader";

export const metadata: Metadata = { title: "Read a label · ClearLabel" };

export default function ReadPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold sm:text-4xl">Read a prescription label</h1>
      <p className="mt-2 max-w-3xl text-lg text-muted">Take a photo of the label, or try a sample. ClearLabel reads it on your device and shows what to do each day. Use the text size buttons at the top if you need bigger print.</p>
      <div className="mt-6"><Reader /></div>
    </div>
  );
}
