import { z } from "zod";

export const outreachPacketStatusSchema = z.enum(["draft", "approved", "sent"]);
export const proposalPacketStatusSchema = z.enum(["draft", "approved", "submitted"]);
