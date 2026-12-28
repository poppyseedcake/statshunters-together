import { Easing, interpolate } from "remotion";
import {
  columns,
  crossings,
  positionAt,
  riders,
  route,
  routeLength,
  tileSize,
  visits,
} from "./ride";

const ink = "#0b1b2b",
  paper = "#fff9e9",
  lime = "#e4ff52";
const progress = (value: number, start: number, duration: number) =>
  interpolate(value, [start, start + duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 0.75, 0.22, 1),
  });

// Both the map and the counters use the first entry into each distinct tile.
export const LiveRoute = ({
  distance,
  elapsed,
  summary,
}: {
  distance: number;
  elapsed: number;
  summary: boolean;
}) => {
  const [x, y] = positionAt(distance);
  const [x0, y0] = route[0];
  const finish = progress(elapsed, 0, 0.28);
  const entered = [...crossings].filter(([, at]) => distance >= at);
  return (
    <>
      <svg width="1280" height="768" style={{ position: "absolute" }}>
        {entered.map(([k, entry]) => {
          const glow = 1 - progress(distance, entry, 160);
          return (
            <rect
              key={k}
              x={(k % columns) * tileSize + 2}
              y={Math.floor(k / columns) * tileSize + 2}
              width={tileSize - 4}
              height={tileSize - 4}
              fill={lime}
              fillOpacity={glow * 0.42}
              stroke={ink}
              strokeWidth={2 + glow * 4}
              strokeOpacity={0.42 + glow * 0.4}
            />
          );
        })}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {[15, 11, 5].map((width, i) => (
            <polyline
              key={width}
              points={route.join(" ")}
              stroke={[paper, ink, lime][i]}
              strokeWidth={width}
              strokeDasharray={`${distance} ${routeLength + 2}`}
            />
          ))}
        </g>
        <circle
          cx={x0}
          cy={y0}
          r="10"
          stroke={paper}
          strokeWidth="3"
          fill={ink}
        />
        <circle cx={x0} cy={y0} r="4" fill={lime} />
        <circle
          cx={x}
          cy={y}
          r={22 + finish * 42}
          fill={lime}
          opacity={(1 - finish) * 0.55}
        />
        <circle cx={x} cy={y} r="11" stroke={ink} strokeWidth="5" fill={lime} />
        <g transform={`translate(${x} ${y}) scale(${finish})`}>
          <path d="M0 -3V-65" stroke={ink} strokeWidth="5" />
          <rect
            x="-47"
            y="-65"
            width="47"
            height="30"
            fill={paper}
            stroke={ink}
            strokeWidth="3"
          />
          <path
            fill={ink}
            d="M-46 -64h15v14h-15zM-16 -64h15v14h-15zM-31 -50h15v14h-15z"
          />
        </g>
      </svg>
      {!summary && (
        <div
          style={{
            position: "absolute",
            top: 210,
            left: 994,
            width: 266,
            padding: 8,
            background: "white",
            borderRadius: 7,
            boxShadow: "0 3px 22px #0004",
            fontFamily: "Arial, sans-serif",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <div
            style={{
              background: "#eee",
              borderBottom: "1px solid #aaa",
              textAlign: "center",
              fontSize: 20,
              fontWeight: 700,
              lineHeight: "42px",
            }}
          >
            New tiles on route
          </div>
          <div style={{ padding: "12px 10px 6px" }}>
            <div style={{ fontSize: 17, marginBottom: 6 }}>
              {entered.length} {entered.length === 1 ? "tile" : "tiles"} crossed
            </div>
            {riders.map(({ name, color }, i) => {
              const isNew = (k: number) => !(visits[k] & (1 << i));
              const scores = entered.filter(([k]) => isNew(k));
              const last = scores.at(-1)?.[1];
              const pulse =
                last === undefined ? 0 : 1 - progress(distance, last, 75);
              return (
                <div key={name} style={{ padding: "6px 0 10px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      fontSize: 21,
                      fontWeight: "bold",
                      height: 40,
                    }}
                  >
                    <div
                      style={{
                        background: color,
                        width: 19,
                        height: 19,
                        borderRadius: 3,
                      }}
                    />
                    {name}
                    <span
                      style={{
                        marginLeft: "auto",
                        fontSize: 31,
                        color,
                        scale: 1 + pulse * 0.15,
                      }}
                    >
                      +{scores.length}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 3, marginTop: 4 }}>
                    {[...crossings].map(([k, entry]) => (
                      <div
                        key={k}
                        style={{
                          flex: 1,
                          borderRadius: 1,
                          height: 9,
                          background:
                            distance < entry
                              ? "#eee"
                              : isNew(k)
                                ? color
                                : "#a4a9af",
                        }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};
