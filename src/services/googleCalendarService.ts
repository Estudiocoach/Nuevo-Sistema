import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "./firebase";

export interface GoogleCalendarEvent {
  title: string;
  description: string;
  location?: string;
  start: string; // ISO string
  end: string;   // ISO string
}

export const googleCalendarService = {
  async connectCalendar(userId: string): Promise<void> {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
    provider.addScope('https://www.googleapis.com/auth/calendar');

    // This forces the "Select Account" prompt every time
    provider.setCustomParameters({
      prompt: 'select_account'
    });

    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        this.saveTokens(credential.accessToken, userId);
      } else {
        throw new Error("No access token returned from Google Auth.");
      }
    } catch (error) {
      console.error('Error connecting to Google Calendar:', error);
      throw error;
    }
  },

  async syncEvents(accessToken: string, events: GoogleCalendarEvent[]): Promise<any> {
    const results = [];
    
    for (const event of events) {
      const gcalEvent = {
        summary: event.title,
        description: event.description,
        location: event.location,
        start: {
          dateTime: event.start,
          timeZone: "America/Argentina/Buenos_Aires",
        },
        end: {
          dateTime: event.end,
          timeZone: "America/Argentina/Buenos_Aires",
        },
      };

      try {
        const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(gcalEvent)
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error?.message || 'Failed to sync event');
        }

        const data = await response.json();
        results.push(data);
      } catch (error) {
        console.error('Failed to sync event:', event.title, error);
        throw error;
      }
    }
    
    return { success: true, results };
  },

  saveTokens(tokens: any, userId?: string) {
    const key = userId ? `google_calendar_tokens_${userId}` : 'google_calendar_tokens';
    localStorage.setItem(key, JSON.stringify(tokens));
  },

  getTokens(userId?: string): any | null {
    const key = userId ? `google_calendar_tokens_${userId}` : 'google_calendar_tokens';
    const tokens = localStorage.getItem(key);
    return tokens ? JSON.parse(tokens) : null;
  },

  clearTokens(userId?: string) {
    const key = userId ? `google_calendar_tokens_${userId}` : 'google_calendar_tokens';
    localStorage.removeItem(key);
  }
};
