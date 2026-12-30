// Persistence Worker bootstrap (T-054a): the save store's requests are served by client-sdk's
// `serveSaves`. It holds no game state and runs no rules.
import { serveSaves } from "client-sdk";

serveSaves();
