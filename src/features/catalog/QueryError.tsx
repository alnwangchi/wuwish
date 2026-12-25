export default function QueryError({ retry }: { retry: () => void }) {
  return (
    <div className="f-center flex-col gap-3 py-12 text-white" role="alert">
      <p>目前無法讀取商品資料</p>
      <button className="underline underline-offset-4" type="button" onClick={() => retry()}>
        重新載入
      </button>
    </div>
  );
}
