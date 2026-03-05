const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const app = express();

app.use(express.json());
app.use(express.static('public'));

// Підключення до бази PostgreSQL на Railway
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Глобальні ціни (однакові для всіх)
let market = {
    eth: { price: 250, vol: 0.02 },
    vlt: { price: 50, vol: 0.25 }
};

// Оновлення ринку кожні 15 секунд
setInterval(() => {
    market.eth.price *= (1 + (Math.random() * 0.04 - 0.02));
    market.vlt.price *= (1 + (Math.random() * 0.4 - 0.2));
    if (market.vlt.price < 5) market.vlt.price = 20; // Щоб не впав в 0
}, 15000);

// API: Логін
app.post('/api/login', async (req, res) => {
    const { name } = req.body;
    try {
        let user = await pool.query('SELECT * FROM players WHERE name = $1', [name]);
        if (user.rows.length === 0) {
            user = await pool.query(
                'INSERT INTO players (name, cash, eth, vlt, gpus) VALUES ($1, 1000, 0, 0, 1) RETURNING *',
                [name]
            );
        }
        res.json({ user: user.rows[0], market });
    } catch (e) { res.status(500).send(e.message); }
});

// API: Продаж монет
app.post('/api/sell', async (req, res) => {
    const { name, coin } = req.body;
    const price = market[coin].price;
    await pool.query(
        `UPDATE players SET cash = cash + (${coin} * ${price}), ${coin} = 0 WHERE name = $1`,
        [name]
    );
    res.json({ success: true });
});

// API: Купівля GPU (Апгрейд)
app.post('/api/upgrade', async (req, res) => {
    const { name } = req.body;
    const user = await pool.query('SELECT * FROM players WHERE name = $1', [name]);
    const cost = user.rows[0].gpus * 600;
    if (user.rows[0].cash >= cost) {
        await pool.query('UPDATE players SET cash = cash - $1, gpus = gpus + 1 WHERE name = $2', [cost, name]);
        res.json({ success: true });
    } else {
        res.status(400).json({ error: "Мало грошей!" });
    }
});

// API: Лідерборд
app.get('/api/leaderboard', async (req, res) => {
    const top = await pool.query('SELECT name, cash FROM players ORDER BY cash DESC LIMIT 10');
    res.json(top.rows);
});

// API: Отримання цін
app.get('/api/market', (req, res) => res.json(market));

// Збереження прогресу (майнінг на клієнті, але запис тут)
app.post('/api/save', async (req, res) => {
    const { name, cash, eth, vlt } = req.body;
    await pool.query('UPDATE players SET cash=$1, eth=$2, vlt=$3 WHERE name=$4', [cash, eth, vlt, name]);
    res.sendStatus(200);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server on ${PORT}`));