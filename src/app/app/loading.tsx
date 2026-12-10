// Vises med det samme, mens siden hentes, så appen ikke virker frosset.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Indlæser">
      <div className="skel" style={{ width: 260, height: 32, marginBottom: 12 }} />
      <div className="skel" style={{ width: 180, height: 16, marginBottom: 28 }} />
      <div className="grid3" style={{ marginBottom: 24 }}>
        {[0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 96 }} />)}
      </div>
      <div className="skel" style={{ height: 220 }} />
    </div>
  );
}
