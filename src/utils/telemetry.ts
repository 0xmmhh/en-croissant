import posthog from "posthog-js";

let initialized = false;

export function syncTelemetry(enabled: boolean) {
    if (enabled) {
        if (!initialized) {
            posthog.init("phc_kgEBtifs0EgWlrl4ROYEbnsQ1b7BS2W5BKLNyXe7f8z", {
                api_host: "https://app.posthog.com",
                autocapture: false,
                capture_pageview: false,
                capture_pageleave: false,
                disable_session_recording: true,
            });
            initialized = true;
        }
        posthog.opt_in_capturing();
    } else if (initialized) {
        posthog.opt_out_capturing();
    }
}

export function captureTelemetryEvent(name: string, properties?: Record<string, unknown>) {
    if (initialized) {
        posthog.capture(name, properties);
    }
}
