import React from 'react';
import {Composition} from 'remotion';
import {Main} from './Main';
import {CastProof} from './CastProof';
import {HairProof} from './HairProof';
import cues from './cues.json';
export const Root: React.FC = () => (
  <>
    <Composition id="Main" component={Main} durationInFrames={cues.frames} fps={30} width={1080} height={1920} />
    <Composition id="HairProof" component={HairProof} durationInFrames={30} fps={30} width={1600} height={900} />
    <Composition id="CastProof" component={CastProof} durationInFrames={30} fps={30} width={1600} height={1000} />
  </>
);
