import Fastify from "fastify";
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import cors from "@fastify/cors";
import bcrypt from "bcryptjs";
import fastifyCookie from "@fastify/cookie";
import * as crypto from "crypto";
import "./queue/emailWorker";

import fastifyJwt from "@fastify/jwt";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    user: {
      sub: string;
    };
  }
}

// FUNCTIONS
const authenticate = async (request: any, reply: any) => {
  try {
    await request.jwtVerify();
  } catch (err) {
    return reply.status(401).send({
      message: "Unauthorized",
    });
  }
};

// PLANS
const allPlans: number[] = [];
allPlans.push(500);
allPlans.push(2000);
allPlans.push(10000);

// GLOBALS
import { type Modalities, allModalities } from "./allModalities";
import { shuffleArray, getRandomNumber, isObjectEmpty, formatCurrency, formatToDecimal } from "./utils";
import { createCardNumbers } from "./functions/createCardNumbers";

// DATABASE
import { pool, query } from "./config/postgres";
import { emailQueue } from "./queue/emailQueue";

// FASTIFY
const fastify = Fastify({
  logger: {
    timestamp: () => {
      const now = new Date().toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      });
      return `,"time":"${now}"`;
    },
  },
  trustProxy: true,
});

interface ResponseStatus {
  text: string;
  code: number;
}
const responseStatus: ResponseStatus = {
  text: "ok",
  code: 200,
};

// ROUTES

// CHANGE DB
fastify.get("/change-db", async () => {
  return { success: false };
  /*
  const packs = await query("SELECT id, modalities FROM packs");
  if (packs.rowCount && packs.rowCount > 0) {
    const atualPacks = packs.rows;
    const newPacks = atualPacks.map((pack) => ({
      ...pack,
      modalities: pack.modalities.map((modality: Modalities) => ({
        ...modality,
        ballQty: modality.type === 3 ? modality.ballLimit : modality.ballQty,
      })),
    }));

    // return newPacks;

    for (let pack of newPacks) {
      await query("UPDATE packs SET modalities = $1 WHERE id = $2", [JSON.stringify(pack.modalities), pack.id]);
    }
  }
    */
});

// WEBHOOKS
fastify.post("/webhook/pagarme", async (request: FastifyRequest, reply: FastifyReply) => {
  const payload = request.body as any;

  console.log();
  console.log("Evento recebido do Pagar.me:", payload);
  console.log();

  if (payload.type === "order.paid" && payload.data.id && payload.data.status) {
    const orderId = payload.data.id;
    const status = payload.data.status;

    if (status !== "paid") {
      return reply.status(200).send({ received: true });
    }

    const aMonth = 2592000; // seconds
    const update = await query(
      `WITH updated_order AS (
        UPDATE orders 
        SET status = 1, paid_at = $1 
        WHERE order_id = $2 AND status = 0 
        RETURNING user_id, plan
      ) 
      UPDATE users 
      SET 
        due_at = GREATEST(COALESCE(users.due_at, $1), $1) + $3, 
        plan = updated_order.plan 
      FROM updated_order 
      WHERE users.id = updated_order.user_id`,
      [Math.floor(Date.now() / 1000), orderId, aMonth],
    );

    if (update.rowCount && update.rowCount > 0) {
      console.log(`Pedido ${orderId} aprovado com sucesso!`);
    }
  }
  return reply.status(200).send({ received: true });
});

// MODALITIES
fastify.get("/modalities", { preHandler: [authenticate] }, async (request: FastifyRequest, reply: FastifyReply) => {
  return reply.status(200).send({
    message: "ok",
    result: allModalities,
  });
});

// APP UPDATED
fastify.get("/appUpdated", { preHandler: [authenticate] }, async (request: FastifyRequest, reply: FastifyReply) => {
  const id = request.user.sub;
  const result = await query("SELECT app_updated FROM users WHERE id = $1", [id]);
  if (result.rowCount && result.rowCount === 1) {
    const appUpdated = result.rows[0].app_updated ?? true;
    return reply.status(200).send({
      message: "ok",
      appUpdated: Boolean(appUpdated),
    });
  } else {
    return reply.status(401).send({
      message: "failed",
    });
  }
});
fastify.patch("/appUpdated", { preHandler: [authenticate] }, async (request: FastifyRequest, reply: FastifyReply) => {
  const id = request.user.sub;
  await query("UPDATE users SET app_updated = true WHERE id = $1", [id]);
  return reply.status(200).send({
    message: "ok",
  });
});

fastify.get(
  "/orders/:id/status",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
    const orderId = request.params.id;

    let status = 0;
    let plan = 0;

    const getOrder = await query("SELECT status,plan FROM orders WHERE order_id = $1", [orderId]);
    if (getOrder.rowCount && getOrder.rowCount > 0) {
      status = getOrder.rows[0].status;
      plan = getOrder.rows[0].plan;
    }

    return reply.status(200).send({
      message: "ok",
      status: status,
      plan: plan,
    });
  },
);
fastify.post(
  "/orders/new",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Body: { plan: number } }>, reply: FastifyReply) => {
    const plan = request.body.plan;
    if (plan !== 1 && plan !== 2) {
      return reply.status(404).send({
        message: "planNotFound",
      });
    }

    const planPrices = [1990, 2990];
    const planNames = ["Básico", "Completo"];
    const amount = planPrices[plan - 1];
    const userId = request.user.sub;

    const getUser = await query("SELECT name, email, phone, document FROM users WHERE id = $1", [userId]);
    if (!getUser.rowCount || getUser.rowCount === 0) {
      return reply.status(404).send({
        message: "userNotFound",
      });
    }

    const name = getUser.rows[0].name;
    const email = getUser.rows[0].email;
    const phone = String(getUser.rows[0].phone).replace(/\D/g, "");
    const document = String(getUser.rows[0].document).replace(/\D/g, "");

    const config: RequestInit = {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Basic ${Buffer.from(process.env.SECRET_KEY + ":").toString("base64")}`,
      },
    };
    const payload = {
      items: [
        {
          amount: amount,
          description: `Plano ${planNames[plan - 1]}`,
          quantity: 1,
          code: String(planNames[plan - 1]),
        },
      ],
      customer: {
        name: name,
        email: email,
        document: document,
        type: document.length > 11 ? "company" : "individual",
        phones: {
          mobile_phone: {
            country_code: "55",
            area_code: phone.slice(0, 2),
            number: phone.slice(2),
          },
        },
      },
      payments: [
        {
          payment_method: "pix",
          pix: {
            expires_in: 3600, // 1 hora
          },
        },
      ],
    };
    config.body = JSON.stringify(payload);
    config.signal = AbortSignal.timeout(10000);

    const response = await fetch("https://api.pagar.me/core/v5/orders", config);
    const result = await response.json();
    console.log();
    console.log(result);
    console.log();
    const orderId = result.id;
    const pixCode = result.charges[0].last_transaction.qr_code;
    const saveOrder = await query(
      "INSERT INTO orders (user_id, plan, amount, order_id, status, created_at) VALUES ($1,$2,$3,$4,$5,$6)",
      [userId, plan, formatToDecimal(amount), orderId, 0, Math.floor(Date.now() / 1000)],
    );
    if (!saveOrder.rowCount || saveOrder.rowCount !== 1) {
      return reply.status(501).send({
        message: "failed",
      });
    }

    return reply.status(201).send({
      message: "ok",
      pixCode: pixCode,
      orderId: orderId,
      amount: formatCurrency(amount),
    });
  },
);

// USER
fastify.get("/user", { preHandler: [authenticate] }, async (request: FastifyRequest, reply: FastifyReply) => {
  const id = request.user.sub;

  interface User {
    name: string;
    document: string;
    email: string;
    phone: string;
    plan: number;
    starts_at: number;
    due_at: number;
    status: number;
  }
  const result = await query<User>(
    "SELECT name,document,email,phone,plan,starts_at,due_at,status FROM users WHERE id = $1",
    [id],
  );
  return reply.status(responseStatus.code).send({
    message: responseStatus.text,
    result: result.rows[0],
  });
});

interface CreateUserBody {
  name: string;
  document: string;
  phone: string;
  email: string;
  password: string;
}
fastify.post("/user/signup", async (request: FastifyRequest<{ Body: CreateUserBody }>, reply: FastifyReply) => {
  const { name, document, phone, email, password } = request.body;
  const time = Math.floor(Date.now() / 1000);

  const passwordHash = await bcrypt.hash(password, 10);

  const result = await query(
    "INSERT INTO users (name, document, email, password, phone, plan, starts_at, due_at, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",
    [
      name,
      document,
      email,
      passwordHash,
      phone,
      0,
      time, // start_at
      time, // due_at
      1, // status
      time, // created_at
    ],
  );

  if (result.rowCount && result.rowCount > 0) {
    responseStatus.code = 201;
  } else {
    responseStatus.text = "failed";
    responseStatus.code = 401;
  }

  return reply.status(responseStatus.code).send({
    message: responseStatus.text,
  });
});

interface SignInBody {
  email: string;
  password: string;
}
fastify.post("/user/signin", async (request: FastifyRequest<{ Body: SignInBody }>, reply: FastifyReply) => {
  const { email, password } = request.body;

  const result = await query("SELECT id,name,email,password,plan,due_at FROM users WHERE email = $1 LIMIT 1", [email]);

  if (!result.rowCount || result.rowCount === 0) {
    return reply.status(401).send({
      message: "Email ou senha inválidos",
    });
  }

  interface UserSignIn {
    id: number;
    name: string;
    email: string;
    password?: string;
    plan: number;
    due_at: number;
  }
  const user: UserSignIn = result.rows[0];

  const isPasswordValid = await bcrypt.compare(password, user.password ?? "");
  if (!isPasswordValid) {
    return reply.status(401).send({
      message: "Email ou senha inválidos",
    });
  }

  // CREATE JWT TOKEN
  const token = await reply.jwtSign(
    { name: user.name, email: user.email },
    { sub: user.id.toString(), expiresIn: "7d" },
  );

  return reply
    .setCookie("token", token, {
      path: "/", // all routes
      secure: process.env.NODE_ENV === "production", // https
      httpOnly: true, // XSS attacks protection
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", // CSRF attacks protection
      maxAge: 7 * 24 * 60 * 60, // expire in 7 days
    })
    .status(200)
    .send({
      message: "ok",
      userId: user.id,
      plan: user.plan,
      due_at: user.due_at,
    });
});
fastify.post("/logout", async (request: FastifyRequest, reply: FastifyReply) => {
  // CREATE JWT TOKEN
  return reply
    .clearCookie("token", {
      path: "/",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    })
    .status(200)
    .send({
      message: "ok",
      userId: "",
    });
});
fastify.post("/recover-password", async (request: FastifyRequest<{ Body: { email: string } }>, reply: FastifyReply) => {
  const email = request.body.email;

  const getUser = await query("SELECT id FROM users WHERE email = $1", [email]);
  if (!getUser.rowCount || !getUser.rows[0].id) {
    return reply.status(401).send({
      message: "ok",
    });
  }
  const userId = getUser.rows[0].id;

  const token = crypto.randomBytes(64).toString("base64url");

  const insertToken = await query("INSERT INTO recovery_tokens (user_id, token, created_at) VALUES ($1, $2, $3)", [
    userId,
    token,
    Math.floor(Date.now() / 1000),
  ]);

  const resetLink = `https://bingou.alexsandrogomes.dev/reset-password?token=${token}`;
  const html = `<h3>Você solicitou uma recuperação de senha.</h3><br><br><p>Clique no link abaixo para redefinir sua senha: <a href="${resetLink}">${resetLink}</a></p>`;
  const from = "Bingou";
  const subject = "Recuperação de Senha";
  await emailQueue.add(
    "sendResetPassword",
    { email, from, subject, html },
    { attempts: 3, backoff: { type: "exponential", delay: 5000 } },
  );

  return reply.status(200).send({
    message: "ok",
  });
});
fastify.patch(
  "/change-password",
  async (
    request: FastifyRequest<{
      Body: { token: string; password: string };
    }>,
    reply: FastifyReply,
  ) => {
    const { token, password } = request.body;
    const checkToken = await query("SELECT user_id,token FROM recovery_tokens WHERE token = $1 AND created_at > $2", [
      token,
      Math.floor(Date.now() / 1000) - 900,
    ]);
    if (token.length >= 64 && checkToken.rowCount && checkToken.rowCount > 0) {
      const userId = checkToken.rows[0].user_id;
      const passwordHash = await bcrypt.hash(password, 10);
      const changePassword = await query("UPDATE users SET password = $1 WHERE id = $2", [passwordHash, userId]);
      if (changePassword.rowCount && changePassword.rowCount > 0) {
        await query("DELETE FROM recovery_tokens WHERE user_id = $1", [userId]);
        return reply.status(200).send({
          message: "ok",
        });
      } else {
        return reply.status(501).send({
          message: "failed-1",
        });
      }
    }
    return reply.status(401).send({
      message: "failed-2",
    });
  },
);

// PACKSauthenticate
fastify.get("/packs", { preHandler: [authenticate] }, async (request: FastifyRequest, reply: FastifyReply) => {
  const userId = request.user.sub;

  const packs = await query(
    "SELECT p.id, p.name, p.created_at, COUNT(c.id)::bigint AS cards FROM packs p LEFT JOIN cards c ON c.pack_id = p.id WHERE p.user_id = $1 GROUP BY p.id ORDER BY p.created_at DESC",
    [userId],
  );

  const userDetails = await query("SELECT plan,due_at FROM users WHERE id = $1", [userId]);
  let plan = 0;
  let due_at = Math.floor(Date.now() / 1000);
  if (userDetails.rowCount && userDetails.rows[0].plan && userDetails.rows[0].due_at) {
    plan = userDetails.rows[0].plan;
    due_at = userDetails.rows[0].due_at;
  }

  return reply.status(200).send({
    message: "ok",
    result: packs.rowCount && packs.rowCount > 0 ? packs.rows : [],
    plan: plan,
    due_at: due_at,
  });
});
interface NewPackBody {
  name: string;
  qty: number;
}

const plans: Array<string> = ["Gratuito", "Basico", "Completo"];
fastify.post(
  "/packs/new",
  { preHandler: authenticate },
  async (request: FastifyRequest<{ Body: NewPackBody }>, reply: FastifyReply) => {
    const userId = request.user.sub;
    const name = request.body.name;
    let qty = request.body.qty;

    const mods = [...allModalities];
    const balls = new Uint8Array();
    const time = Math.floor(Date.now() / 1000);

    let limit: number = allPlans[0];

    const userDetails = await query("SELECT plan,due_at FROM users WHERE id = $1", [userId]);
    if (Number(userDetails.rows[0].due_at) > Math.floor(Date.now() / 1000)) {
      limit = allPlans[userDetails.rows[0].plan];
    }

    if (qty > limit) {
      return reply.status(400).send({
        message: `Limite máximo de ${limit} cartelas por maço no plano ${plans[userDetails.rows[0].plan]}.`,
      });
    }

    const startTime = Date.now();

    const createPack = await query(
      "INSERT INTO packs (user_id, name, modalities, balls, goods, winnings, starts_at, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
      [userId, name, JSON.stringify(mods), balls, JSON.stringify([]), JSON.stringify([]), time, time],
    );
    const packId: number = createPack.rows[0].id;

    console.log(``);
    console.log(`Create Pack: ${Date.now() - startTime}ms`);
    console.log(``);

    // GENERATE CARDS
    const cards: Uint8Array[] = [];

    const base: number[] = [];
    for (let d = 1; d <= 75; d++) base.push(d);

    for (let c = 0; c < qty; c++) {
      cards.push(createCardNumbers(base));
    }

    const cardsTime = Date.now();

    // const batchLimit = 1000;
    // for (let a = 0; a < cards.length; a += batchLimit) {
    // const chunk = cards.slice(a, a + batchLimit);
    // const values = [];
    // const valueTuples = [];
    // let paramIndex = 1;
    //
    // for (const cardNumbers of chunk) {
    // valueTuples.push(
    // `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3})`,
    // );
    // values.push(packId, userId, cardNumbers, time);
    // paramIndex += 4;
    // }
    //
    // const sql = `INSERT INTO cards (pack_id, user_id, numbers, created_at) VALUES ${valueTuples.join(", ")}`;
    //
    // await query(sql, values);
    // }

    const packIds = new Array(cards.length).fill(packId);
    const userIds = new Array(cards.length).fill(userId);
    const times = new Array(cards.length).fill(time);

    await query(
      `INSERT INTO cards (pack_id, user_id, numbers, created_at)SELECT * FROM UNNEST($1::bigint[], $2::bigint[], $3::bytea[], $4::bigint[])`,
      [packIds, userIds, cards, times],
    );

    // while (cards.length > 0) {
    // for (let c = 0; c < cards.length; c++) {
    // const insert = await query(
    // "INSERT INTO cards (pack_id, user_id, numbers, created_at) VALUES ($1, $2, $3, $4)",
    // [packId, userId, cards[c], time],
    // );
    // if (insert.rowCount && insert.rowCount > 0) {
    // cards.splice(c, 1);
    // }
    // }
    // }

    console.log(``);
    console.log(`Create Cards: ${Date.now() - cardsTime}ms`);
    console.log(``);

    return reply.status(201).send({
      message: "ok",
      result: {
        packId: packId,
      },
    });
  },
);
fastify.get(
  "/packs/:id",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Params: { id: number } }>, reply: FastifyReply) => {
    const userId = request.user.sub;
    const packId = request.params.id;

    const pack = await query(
      "SELECT id, name, modalities, balls, goods, winnings FROM packs WHERE id = $1 AND user_id = $2",
      [packId, userId],
    );
    if (pack.rowCount === 0) {
      return reply.status(401).send({
        message: "Maço não encontrado!",
      });
    }

    const cards = await query("SELECT id, numbers FROM cards WHERE pack_id = $1 AND user_id = $2", [packId, userId]);

    return reply.status(200).send({
      message: "ok",
      result: {
        ...pack.rows[0],
        cards: cards.rows,
        allModalities: allModalities,
      },
    });
  },
);

interface Goods {
  ball: number;
  modality: string;
  card: number;
}
interface PacksPatchBody {
  action: string;
  ball: number;
  balls: number[];
  goods: Goods[];
  winnings: Array<object>;
  modalities: Modalities[];
}
interface CardWinningObject {
  id: number;
  numbers: number[];
  pattern: number[];
}
interface WinningsObject {
  modality: {
    id: number;
    name: string;
  };
  cards: CardWinningObject[];
}
interface Winnings {
  ball: number;
  winnings: WinningsObject[];
}
fastify.patch(
  "/packs/:id",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Body: PacksPatchBody; Params: { id: number } }>, reply: FastifyReply) => {
    const { balls, goods, winnings, modalities } = request.body;

    const winningsList: Winnings[] = isObjectEmpty(winnings) ? [] : (winnings as Winnings[]);

    const packId = request.params.id;
    const userId = request.user.sub;

    const fieldsToUpdate = [];
    const values = [];
    let queryIndex = 1;

    if (balls !== undefined) {
      fieldsToUpdate.push(`balls = $${queryIndex++}`);
      values.push(new Uint8Array(balls));
    }
    if (goods !== undefined) {
      fieldsToUpdate.push(`goods = $${queryIndex++}`);
      values.push(JSON.stringify(goods));
    }
    if (winnings !== undefined) {
      fieldsToUpdate.push(`winnings = $${queryIndex++}`);

      const newWinnings = winningsList
        .map((item) => ({
          ...item,
          winnings: item.winnings.filter((winning) => winning.cards.length > 0),
        }))
        .filter((item) => item.winnings.length > 0);

      values.push(JSON.stringify(newWinnings));
    }
    if (modalities !== undefined) {
      fieldsToUpdate.push(`modalities = $${queryIndex++}`);
      values.push(JSON.stringify(modalities));
    }

    if (fieldsToUpdate.length === 0) {
      return reply.status(200).send({
        message: "ok",
      });
    }

    const update = await query(
      `UPDATE packs SET ${fieldsToUpdate.join(", ")} WHERE id = $${queryIndex++} AND user_id = $${queryIndex++}`,
      [...values, packId, userId],
    );

    return reply.status(201).send({
      message: update.rowCount && update.rowCount === 1 ? "ok" : "failed",
    });
  },
);
fastify.delete(
  "/packs/:id",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Params: { id: number } }>, reply: FastifyReply) => {
    const userId = request.user.sub;
    const packId = request.params.id;
    const removePack = await query("DELETE FROM packs WHERE id = $1 AND user_id = $2", [packId, userId]);
    if (removePack.rowCount === 1) {
      return reply.status(200).send({
        message: "ok",
      });
    } else {
      return reply.status(404).send({
        message: "Failed",
      });
    }
  },
);

fastify.post(
  "/pack/:id/addCards",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Body: { qty: number }; Params: { id: number } }>, reply: FastifyReply) => {
    const qty = request.body.qty;
    const packId = request.params.id;
    const userId = request.user.sub;

    let limit: number = allPlans[0];
    const userDetails = await query(
      "SELECT p.plan, p.due_at, COUNT(c.id)::bigint AS cards FROM users p LEFT JOIN cards c ON c.pack_id = $1 WHERE p.id = $2 GROUP BY p.plan, p.due_at",
      [packId, userId],
    );

    if (Number(userDetails.rows[0].due_at) > Math.floor(Date.now() / 1000)) {
      console.log("Here");
      limit = allPlans[userDetails.rows[0].plan];
    }
    if (Number(userDetails.rows[0].cards) + qty > limit) {
      return reply.status(400).send({
        message: `Limite máximo de ${limit} excedido.`,
      });
    }

    // GENERATE CARDS
    const cards: Uint8Array[] = [];

    const base: number[] = [];
    for (let d = 1; d <= 75; d++) base.push(d);

    for (let c = 0; c < qty; c++) {
      cards.push(createCardNumbers(base));
    }

    const time = Math.floor(Date.now() / 1000);

    // while (cards.length > 0) {
    // for (let c = 0; c < cards.length; c++) {
    // const insert = await query(
    // "INSERT INTO cards (pack_id, user_id, numbers, created_at) VALUES ($1, $2, $3, $4)",
    // [packId, userId, cards[c], time],
    // );
    // if (insert.rowCount && insert.rowCount > 0) {
    // cards.splice(c, 1);
    // }
    // }
    // }

    const packIds = new Array(cards.length).fill(packId);
    const userIds = new Array(cards.length).fill(userId);
    const times = new Array(cards.length).fill(time);

    await query(
      `INSERT INTO cards (pack_id, user_id, numbers, created_at)SELECT * FROM UNNEST($1::bigint[], $2::bigint[], $3::bytea[], $4::bigint[])`,
      [packIds, userIds, cards, times],
    );

    return reply.status(201).send({
      message: cards.length > 0 ? "ok" : "Falha ao adicionar cartelas.",
    });
  },
);

// CARDS
fastify.delete(
  "/cards/:id",
  { preHandler: [authenticate] },
  async (request: FastifyRequest<{ Params: { id: number } }>, reply: FastifyReply) => {
    const userId = request.user.sub;
    const id = request.params.id;

    const removeCard = await query("DELETE FROM cards WHERE id = $1 AND user_id = $2", [id, userId]);
    if (removeCard.rowCount === 1) {
      return reply.status(200).send({
        message: "ok",
      });
    } else {
      return reply.status(404).send({
        message: "Failed",
      });
    }
  },
);
fastify.patch(
  "/cards/:id",
  { preHandler: [authenticate] },
  async (
    request: FastifyRequest<{
      Body: { numbers: number[] };
      Params: { id: number };
    }>,
    reply: FastifyReply,
  ) => {
    const { numbers } = request.body;

    const cardId = request.params.id;
    const userId = request.user.sub;

    const update = await query(`UPDATE cards SET numbers = $1 WHERE id = $2 AND user_id = $3`, [
      new Uint8Array(numbers),
      cardId,
      userId,
    ]);

    return reply.status(200).send({
      message: update.rowCount && update.rowCount === 1 ? "ok" : "failed",
    });
  },
);

const start = async () => {
  try {
    await fastify.register(cors, {
      origin: [
        "https://bingou.alexsandrogomes.dev",
        "http://localhost:5173",
        "http://192.168.100.15:5173",
        "http://localhost:1171",
      ],
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    });

    await fastify.register(fastifyCookie);

    if (!process.env.JWT_SECRET) {
      throw new Error("Environment variable JWT_SECRET unset");
    }

    await fastify.register(fastifyJwt, {
      secret: process.env.JWT_SECRET,
      cookie: {
        cookieName: "token",
        signed: false,
      },
    });

    await fastify.listen({
      port: Number(process.env.NODE_PORT),
      host: "0.0.0.0",
    });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
