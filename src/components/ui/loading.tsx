export function LoadingRows({ label }: { label: string }) {
  return <div className="loading-state" role="status"><p>{label}</p><span aria-hidden="true"/><span aria-hidden="true"/><span aria-hidden="true"/></div>
}
