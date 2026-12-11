/** An error whose message is written for the person using the app. Messages
 * from servers and native modules are not, and should not be shown as is. */
export class UserFacingError extends Error {}
