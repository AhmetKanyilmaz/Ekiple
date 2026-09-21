import { z } from "zod";

import { QrDisplay } from "./qr-display";

type PageProps = { params: Promise<{ deviceId: string }> };

export default async function DisplayPage({ params }: PageProps) {
  const parsed = z
    .string()
    .uuid()
    .safeParse((await params).deviceId);
  return <QrDisplay deviceId={parsed.success ? parsed.data : ""} />;
}
