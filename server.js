// server.js
const express = require('express');
const mysql = require('mysql2/promise'); // mysql2/promise 사용
const path = 'path';
const app = express();
const PORT = 3000;

// --- 데이터베이스 연결 설정 ---
const dbConfig = {
    host: 'localhost',      // DB 주소 (보통 localhost)
    user: 'root',           // DB 계정 아이디
    password: 'YOUR_PASSWORD', // DB 계정 비밀번호를 여기에 입력하세요.
    database: 'market_db'   // 사용할 데이터베이스 이름
};

// --- 미들웨어 설정 ---
app.use(express.json()); // 클라이언트가 보내는 JSON 데이터를 파싱하기 위함
app.use(express.static(path.join(__dirname, 'public'))); // 'public' 폴더의 정적 파일(html, css, js)을 제공

// --- API 엔드포인트 ---

// [사용자] 상품 목록 가져오기
app.get('/api/products/:storeId', async (req, res) => {
    try {
        const connection = await mysql.createConnection(dbConfig);
        const [rows] = await connection.query('SELECT id, name, price FROM Products');
        await connection.end();
        res.json(rows);
    } catch (error) {
        console.error('DB 조회 실패:', error);
        res.status(500).json({ message: '상품 목록을 불러오는 데 실패했습니다.' });
    }
});

// [관리자] 주문 내역 가져오기
app.get('/orders/:storeId', async (req, res) => {
    try {
        const connection = await mysql.createConnection(dbConfig);
        // 최신 주문이 위로 오도록 정렬
        const [orders] = await connection.query('SELECT * FROM Orders ORDER BY order_date DESC');

        for (const order of orders) {
            const [items] = await connection.query(
                `SELECT p.name, oi.quantity
                 FROM Order_Items oi
                 JOIN Products p ON oi.product_id = p.id
                 WHERE oi.order_id = ?`,
                [order.order_id]
            );
            order.items = items;
        }
        await connection.end();
        res.json(orders);
    } catch (error) {
        console.error('DB 조회 실패:', error);
        res.status(500).json({ message: '주문 내역을 불러오는 데 실패했습니다.' });
    }
});

// [사용자] 신규 주문 추가하기
app.post('/api/orders', async (req, res) => {
    const { userId, totalPrice, items } = req.body;
    let connection; // 트랜잭션을 위해 바깥에서 선언

    try {
        connection = await mysql.createConnection(dbConfig);
        await connection.beginTransaction(); // 트랜잭션 시작

        // 1. Orders 테이블에 주문 추가
        const [orderResult] = await connection.query(
            'INSERT INTO Orders (user_id, total_price) VALUES (?, ?)',
            [userId, totalPrice]
        );
        const newOrderId = orderResult.insertId;

        // 2. Order_Items 테이블에 각 상품 추가
        for (const item of items) {
            await connection.query(
                'INSERT INTO Order_Items (order_id, product_id, quantity) VALUES (?, ?, ?)',
                [newOrderId, item.id, item.quantity]
            );
        }

        await connection.commit(); // 모든 쿼리가 성공하면 커밋
        await connection.end();
        res.status(201).json({ message: '주문이 성공적으로 접수되었습니다.', orderId: newOrderId });

    } catch (error) {
        if (connection) await connection.rollback(); // 오류 발생 시 롤백
        console.error('DB 삽입 실패:', error);
        res.status(500).json({ message: '주문 처리에 실패했습니다.' });
    }
});

// --- 서버 실행 ---
app.listen(PORT, () => {
    console.log(`서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
});