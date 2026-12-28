import { AbsoluteFill, Img, staticFile } from "remotion";
import { crossings, positionAt, route, routeLength } from "./ride";
import layout from "./layout.json";
const { highlights } = layout;

const background = (
  <AbsoluteFill
    style={{ display: "grid", gridTemplateColumns: "repeat(5,256px)" }}
  >
    {Array.from({ length: 15 }, (_, i) => (
      <Img
        key={i}
        src={staticFile(`${4545 + (i % 5)}-${2775 + Math.floor(i / 5)}.png`)}
        width={256}
        height={256}
      />
    ))}
  </AbsoluteFill>
);

// The line belongs to the planner, using the same casing and endpoints as
// the repository's example route. The extension supplies the layers beneath it.
const Route = ({ distance }: { distance: number }) => (
  <svg width="1280" height="768" style={{ position: "absolute" }}>
    {[10, 6].map((width, i) => (
      <polyline
        key={width}
        points={route.join(" ")}
        fill="none"
        stroke={i ? "#25345b" : "white"}
        strokeWidth={width}
        strokeDasharray={`${distance} ${routeLength + 2}`}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    ))}
    {[route[0], positionAt(distance)].map(([cx, cy], i) => (
      <circle
        key={i}
        cx={cx}
        cy={cy}
        r="7"
        stroke="white"
        strokeWidth="3"
        fill="#25345b"
      />
    ))}
  </svg>
);

export const RideMap = ({
  stage,
  distance,
  reportedDistance,
}: {
  stage: number | "solo";
  distance: number;
  reportedDistance: number;
}) => (
  <AbsoluteFill>
    {background}
    <Img
      style={{ position: "absolute" }}
      src={staticFile(`capture/map-${stage}.svg`)}
    />
    {highlights.map(
      (k) =>
        reportedDistance >= crossings.get(k)! && (
          <Img
            key={k}
            style={{ position: "absolute" }}
            src={staticFile(`capture/new-${k}.svg`)}
          />
        ),
    )}
    {distance >= 0 && <Route distance={distance} />}
    <Img
      src={staticFile("capture/zoom.png")}
      style={{ position: "absolute", left: 10, top: 10 }}
    />
    <div
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        padding: "2px 6px",
        background: "#ffffffd9",
        font: "12px Arial, sans-serif",
        color: "#333",
      }}
    >
      Demo route · © OpenStreetMap contributors · openstreetmap.org/copyright
    </div>
  </AbsoluteFill>
);
