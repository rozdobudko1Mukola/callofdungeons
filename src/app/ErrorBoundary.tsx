import { Component, type ReactNode } from 'react';
import CrashScreen from '../screens/Crash/CrashScreen';

/**
 * The last net: an error outside the router (the session provider, the router
 * itself). Errors of screens are caught by `errorElement` of the root route.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <CrashScreen /> : this.props.children;
  }
}
