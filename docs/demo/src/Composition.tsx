import {
  AbsoluteFill,
  Img,
  Easing,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Captions } from "./Captions";
import { LiveRoute } from "./LiveRoute";
import { RideMap } from "./Map";
import { route, routeLength, stages, positionAt } from "./ride";
import layout from "./layout.json";
const { states, resultHeight } = layout;

const popupX = 994,
  popupY = 20;
const drawAt = 10.4;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const distanceAt = (t: number, drawDuration = 3.65) =>
  t < drawAt
    ? -1
    : interpolate(t, [drawAt, drawAt + drawDuration], [0, routeLength], {
        ...clamp,
        easing: Easing.bezier(0.22, 0.08, 0.72, 0.98),
      });

// Use the actual hit targets measured during the popup capture.
const moves = [
  [0, 0, 936, 253],
  ...stages.slice(1).map(({ at }, i) => {
    const [x, y] = states[i + 1].target!;
    return [at, i === 0 ? 0.73 : 0.45, x + popupX, y + popupY];
  }),
  [drawAt, 1, ...route[0]],
];

function cursor(t: number, distance: number) {
  if (distance >= 0) {
    const [x, y] = positionAt(distance);
    const p = interpolate(t, [14.4, 15.2], [0, 1], {
      ...clamp,
      easing: Easing.inOut(Easing.cubic),
    });
    return [x + (1204 - x) * p + 50 * Math.sin(p * Math.PI), y + (-35 - y) * p];
  }
  const next = moves.findIndex(([at]) => at > t);
  const [last, , x, y] = moves[next - 1];
  const [at, duration, x1, y1] = moves[next];
  const p = interpolate(t, [at - duration, at], [0, 1], {
    ...clamp,
    easing: Easing.bezier(0.42, 0.03, 0.24, 1),
  });
  // Park the tip beside the selected control so its state stays visible.
  const rest =
    last === 0
      ? 0
      : (1 - p) *
        interpolate(t, [last + 0.12, last + 0.38], [0, 1], {
          ...clamp,
          easing: Easing.inOut(Easing.quad),
        });
  return [
    x + (x1 - x) * p - 23 * rest,
    y +
      8 * rest +
      (y1 - y) * p -
      Math.min(55, Math.abs(x1 - x) * 0.15) * Math.sin(p * Math.PI),
  ];
}

function soloCursor(time: number) {
  const [x, y] = layout.toggleTarget;
  const move = interpolate(time, [24, 25.9], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  const rest = interpolate(time, [26.1, 26.55], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.quad),
  });
  return [
    1210 + (popupX + x - 1210) * move - 25 * rest,
    -34 + (popupY + y + 34) * move + 10 * rest,
  ];
}

export const Together = ({
  live = false,
  captioned = false,
}: {
  live?: boolean;
  captioned?: boolean;
}) => {
  const duration = live ? 4.65 : 3.65;
  const openResults = live ? 16.45 : 15.25;
  const { fps, width } = useVideoConfig();
  const time = useCurrentFrame() / fps;
  // Match the existing actions to the caption cues and hold the final score.
  const t = captioned
    ? interpolate(
        time,
        [0, 2.4, 3.55, 7, 10, 13, 16, 20, 21],
        [
          0,
          1.15,
          2.25,
          4.35,
          6.35,
          8.35,
          drawAt,
          drawAt + duration,
          openResults,
        ],
        clamp,
      )
    : time;
  const solo = captioned && time >= 26;
  const returning = captioned && time >= 24;
  const stage = stages.filter((s) => t >= s.at).length - 1;
  const distance = distanceAt(t, duration);
  const showLive = live && distance >= 0 && !solo;
  const [x, y] = returning ? soloCursor(time) : cursor(t, distance);
  const summary = t >= openResults;
  const target = states[stage + 1]?.target;
  const hover =
    stage < 2 &&
    target &&
    Math.abs(x - popupX - target[0]) < 7 &&
    Math.abs(y - popupY - target[1]) < 7;
  const panel = solo
    ? "solo"
    : summary
      ? "summary"
      : hover
        ? `hover-${stage + 1}`
        : `panel-${stage}`;
  return (
    <AbsoluteFill
      style={{
        width: 1280,
        height: 768,
        scale: width / 1280,
        transformOrigin: "top left",
      }}
    >
      <RideMap
        stage={solo ? "solo" : stage}
        distance={live && !solo ? -1 : distance}
        reportedDistance={live ? -1 : distanceAt(t - 0.3)}
      />
      {showLive && (
        <LiveRoute
          summary={summary}
          distance={distance}
          elapsed={t - drawAt - duration}
        />
      )}
      {(distance < 0 || summary) && (
        <Img
          src={staticFile(`capture/${panel}.png`)}
          style={{
            position: "absolute",
            left: popupX,
            top: popupY,
            width: 266,
            height: solo
              ? layout.soloHeight
              : summary
                ? resultHeight
                : states[stage].height,
            borderRadius: 7,
            boxShadow: "0 3px 22px #0004",
          }}
        />
      )}
      {captioned && <Captions time={time} />}
      {(!showLive || returning) && (
        <svg
          width="25"
          height="32"
          style={{
            position: "absolute",
            left: x - 2,
            top: y - 2,
            filter: "drop-shadow(0 1px 1px #0006)",
          }}
        >
          <path
            d="M2 2L2 24L8 18L13 28L17 26L12 16L21 16Z"
            stroke="white"
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="black"
          />
        </svg>
      )}
    </AbsoluteFill>
  );
};
