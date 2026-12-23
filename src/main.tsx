import './styles/fonts';
import './styles/global.css';
import { loadChunk } from './app/loadChunk';
import { finishForgetting } from './data/deviceKeys';
import { hideLanding, isLandingShown, showLanding } from './landing/show';

finishForgetting();

// The landing and the app are separate chunks (0.10). The app loads at `/` too:
// it alone knows whether the person has signed in here.
if (isLandingShown()) showLanding();
else hideLanding();
void loadChunk('start', () => import('./app/start'));
