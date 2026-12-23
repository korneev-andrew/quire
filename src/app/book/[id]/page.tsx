"use client";

import { useParams } from "next/navigation";
import { Reader } from "@/components/Reader";
import { bookIdFromParam } from "@/lib/routes";

export default function BookPage() {
  const params = useParams<{ id: string }>();
  return <Reader bookId={bookIdFromParam(params.id)} />;
}
