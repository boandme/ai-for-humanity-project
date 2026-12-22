import type { Metadata } from "next";
import { Reader } from "@/components/Reader";

export const metadata: Metadata = { title: "Read a label · ClearLabel" };

export default function ReadPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Read a prescription label</h1>
      <p className="mt-2 max-w-3xl text-muted">Take a clear photo of the label, held flat, in good light. ClearLabel reads it on your device and shows what to do each day.</p>
      <div className="mt-6"><Reader /></div>
    </div>
  );
}
