import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "羽局 · 多人轮转赛",
  description: "排出双打对阵，共同记分，查看排名与个人战绩。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
