export function WindowDots() {
  return <span className="game-window-dots" aria-hidden="true"><i /><i /><i /></span>;
}

export function GameWindowBar({ title }: { title: string }) {
  return <div className="game-window-bar"><WindowDots /><span>{title}</span></div>;
}
