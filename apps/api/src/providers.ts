/** Optional adapters for subsequent phases. No provider is registered at startup. */
export interface LanguageModel {
  summarize(text: string, language: string): Promise<string>;
}
export interface SpeechRecognition {
  transcribe(audio: Uint8Array, language: string): Promise<string>;
}
export interface SpeechSynthesis {
  synthesize(text: string, language: string): Promise<Uint8Array>;
}
export interface ImageUnderstanding {
  describe(image: Uint8Array): Promise<string>;
}
export interface Embeddings {
  embed(text: string): Promise<readonly number[]>;
}
export interface Telephony {
  requestCallback(
    consentRef: string,
    recipientRef: string,
  ): Promise<{ callId: string }>;
}
export interface Geography {
  search(
    place: string,
  ): Promise<
    ReadonlyArray<{ label: string; latitude: number; longitude: number }>
  >;
}
export interface IdentityProvider {
  verify(assertion: string): Promise<{
    subject: string;
    provider: "citizen_otp" | "official";
    mfaVerified: boolean;
  }>;
}
