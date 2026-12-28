import { Composition } from "remotion";
import { Together } from "./Composition";

export const RemotionRoot = () => (
  <>
    <Composition
      id="TogetherCaptioned"
      component={Together}
      defaultProps={{ live: true, captioned: true }}
      width={1920}
      height={1152}
      durationInFrames={900}
      fps={30}
    />
    <Composition
      id="TogetherLive"
      component={Together}
      defaultProps={{ live: true }}
      width={1920}
      height={1152}
      durationInFrames={576}
      fps={30}
    />
    <Composition
      id="Together"
      defaultProps={{ live: false }}
      component={Together}
      width={1920}
      height={1152}
      durationInFrames={540}
      fps={30}
    />
  </>
);
