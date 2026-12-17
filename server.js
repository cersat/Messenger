const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 8080;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "data.json");

let db = { nextId: { user: 1, chat: 1, message: 1 }, users: [], chats: [], messages: [] };
if (fs.existsSync(DATA_FILE)) {
	db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function save() {
	fs.writeFileSync(DATA_FILE, JSON.stringify(db));
}

function send(res, code, data) {
	res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
	res.end(JSON.stringify(data));
}

function readBody(req) {
	return new Promise((resolve, reject) => {
		let body = "";
		req.on("data", (chunk) => body += chunk);
		req.on("end", () => {
			try {
				resolve(body ? JSON.parse(body) : {});
			} catch (e) {
				reject(e);
			}
		});
	});
}

async function handle(req, res) {
	const url = new URL(req.url, "http://localhost");
	const parts = url.pathname.split("/").filter(Boolean);

	if (parts[0] === "users" && parts.length === 1) {
		if (req.method === "GET") return send(res, 200, db.users);
		if (req.method === "POST") {
			const body = await readBody(req);
			if (typeof body.name !== "string" || !body.name) return send(res, 400, { error: "name required" });
			const user = { id: db.nextId.user++, name: body.name };
			db.users.push(user);
			save();
			return send(res, 201, user);
		}
	}

	if (parts[0] === "chats" && parts.length === 1) {
		if (req.method === "GET") return send(res, 200, db.chats);
		if (req.method === "POST") {
			const body = await readBody(req);
			if (typeof body.title !== "string" || !body.title) return send(res, 400, { error: "title required" });
			const members = Array.isArray(body.members) ? body.members : [];
			if (!members.every((id) => db.users.some((u) => u.id === id))) return send(res, 400, { error: "unknown member" });
			const chat = { id: db.nextId.chat++, title: body.title, members };
			db.chats.push(chat);
			save();
			return send(res, 201, chat);
		}
	}

	if (parts[0] === "chats" && parts[2] === "messages" && parts.length === 3) {
		const chatId = Number(parts[1]);
		if (!db.chats.some((c) => c.id === chatId)) return send(res, 404, { error: "chat not found" });
		if (req.method === "GET") return send(res, 200, db.messages.filter((m) => m.chatId === chatId));
		if (req.method === "POST") {
			const body = await readBody(req);
			if (!db.users.some((u) => u.id === body.userId)) return send(res, 400, { error: "unknown user" });
			if (typeof body.text !== "string" || !body.text) return send(res, 400, { error: "text required" });
			const message = { id: db.nextId.message++, chatId, userId: body.userId, text: body.text, time: Date.now() };
			db.messages.push(message);
			save();
			return send(res, 201, message);
		}
	}

	send(res, 404, { error: "not found" });
}

http.createServer((req, res) => {
	handle(req, res).catch(() => send(res, 400, { error: "bad request" }));
}).listen(PORT, () => console.log("listening on " + PORT));
