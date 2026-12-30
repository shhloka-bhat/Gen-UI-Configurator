import { MongoClient } from "mongodb";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import type { Airport, Booking, Flight, Ticket, User } from "../lib/model";
const uri =
  process.env.MONGODB_URI ||
  "mongodb://127.0.0.1:27187/tideway_india?replicaSet=tideway";
const state = globalThis as typeof globalThis & {
  tidewayConnection?: { uri: string; client: MongoClient };
};
if (state.tidewayConnection?.uri !== uri) {
  void state.tidewayConnection?.client.close();
  state.tidewayConnection = {
    uri,
    client: new MongoClient(uri, { serverSelectionTimeoutMS: 10000 }),
  };
}
export const client = state.tidewayConnection.client;
export const db = client.db();
export const users = db.collection<
    User & { hash: string; salt: string; recovery: string; draft?: string }
  >("users"),
  flights = db.collection<Flight>("flights"),
  bookings = db.collection<Booking>("bookings"),
  airports = db.collection<Airport>("airports"),
  tickets = db.collection<Ticket & { owner: string }>("tickets"),
  sessions = db.collection<{ _id: string; owner: string; expires: Date }>(
    "sessions",
  ),
  events = db.collection<{
    _id: string;
    subject: string;
    session: string;
    at: Date;
    name: string;
    surface: string;
    value: string;
  }>("events"),
  searches = db.collection<{ at: Date; subject: string }>("searches");
export const token = () => randomBytes(24).toString("hex");
export const hash = async (password: string, salt: string) =>
  ((await promisify(scrypt)(password, salt, 64)) as Buffer).toString("hex");
export const dev = process.env.NODE_ENV === "development";
export const now = () =>
  dev && process.env.DEMO_NOW ? Date.parse(process.env.DEMO_NOW) : Date.now();
export const quotes = db.collection<{
  _id: string;
  expires: Date;
  amount: number;
  terms: string;
}>("quotes");
export const locks = db.collection<{
  _id: string;
  ids: string[];
  bases: number[];
  expires: Date;
}>("fareLocks");
