export const metadata = { title: "离线" };

export default function OfflinePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-bold">当前处于离线状态</h1>
      <p className="text-stone-500">网络恢复后请刷新页面继续使用。</p>
    </main>
  );
}
