// Runs only in the build (vite/landing.ts): the landing as HTML for index.html.
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { uk } from '../strings/uk';
import { Landing } from './Landing';

export const prerendered = {
  html: renderToString(
    <StrictMode>
      <Landing />
    </StrictMode>,
  ),
  title: uk.landing.title,
  description: uk.landing.description,
  heading: uk.appName,
  imageAlt: uk.landing.imageAlt,
};
