declare global {
  interface Window {
    /** Set by /sdk/capslock-analytics.js. Missing when the visitor opted out of counting. */
    __capslockTrack?: (kind: string, target: string, meta?: string, value?: number) => void;
    __capslockVisitor?: () => string;
  }
}

export const trackXShare = (from: string) => window.__capslockTrack?.('x_share', from);

/** The random id the site already uses to count visitors, or undefined when counting is off. */
export const visitorId = () => window.__capslockVisitor?.();
