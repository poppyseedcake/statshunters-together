import { interpolate } from "remotion";

const cues = [
  [0, "Start with ", "your own tiles"],
  [2, "Add your ", "riding buddies"],
  [4, "See ", "who’s been where"],
  [7, "Find tiles ", "nobody has visited"],
  [10, "See what you’ve ", "all explored"],
  [13, "Discover ", "who’s missing each tile"],
  [16, "Plan one ride. ", "Collect new tiles together."],
  [21, "See how many new tiles\n", "each rider gets"],
  [24, "", "Riding solo?"],
  [26, "Switch back to ", "classic StatsHunters", "\nwith one click"],
] as const;

export const Captions = ({ time }: { time: number }) => {
  const index = cues.filter(([at]) => time >= at).length - 1;
  const [start, before, accent, after = ""] = cues[index];
  const end = cues[index + 1]?.[0] ?? 30;
  const opacity = interpolate(
    time,
    [start, start + 0.15, end - 0.15, end],
    [index === 0 ? 1 : 0, 1, 1, 0],
  );
  return (
    <div
      style={{
        position: "absolute",
        top: 22,
        left: 497,
        transform: "translateX(-50%)",
        opacity,
        background: "rgba(11,27,43,.93)",
        padding: "12px 24px 14px",
        borderRadius: 13,
        color: "white",
        font: "bold 36px/1.16 Arial, sans-serif",
        letterSpacing: "-.7px",
        textAlign: "center",
        whiteSpace: "pre",
        boxShadow: "0 3px 14px #0002",
      }}
    >
      {before}
      <span style={{ color: "#e4ff52" }}>{accent}</span>
      {after}
    </div>
  );
};
