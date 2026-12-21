import ShuffleSequence from "./components/ShuffleSequence";

export default function App() {
  return (
    <main className="app">
      <div className="reel-frame">
        <ShuffleSequence runKey={0} paused={false} />
      </div>
    </main>
  );
}
