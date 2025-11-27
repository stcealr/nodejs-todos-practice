const express = require('express');
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE
};

const pool = mysql.createPool(dbConfig);

app.use((req, res, next) => {
    req.pool = pool;
    next();
});

app.get('/', async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const pageSize = 10;
    const offset = (page - 1) * pageSize;
    const search = req.query.search || '';
    
    let whereClause = '';
    let queryParams = [];

    if (search) {
        whereClause = 'WHERE title LIKE ?';
        queryParams.push(`%${search}%`);
    }

    try {
        const [totalCountRows] = await pool.query(`SELECT COUNT(*) as total FROM posts ${whereClause}`, queryParams);
        const totalCount = totalCountRows[0].total;
        const totalPages = Math.ceil(totalCount / pageSize);

        const [posts] = await pool.query(
            `SELECT id, title, views, created_at FROM posts ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
            [...queryParams, pageSize, offset]
        );

        res.render('list', { 
            posts: posts, 
            currentPage: page, 
            totalPages: totalPages, 
            search: search 
        });
    } catch (error) {
        console.error('Error fetching posts:', error);
        res.status(500).send('서버 오류');
    }
});

app.get('/post/:id', async (req, res) => {
    const postId = req.params.id;
    try {
        await pool.query('UPDATE posts SET views = views + 1 WHERE id = ?', [postId]);

        const [posts] = await pool.query('SELECT * FROM posts WHERE id = ?', [postId]);

        if (posts.length === 0) {
            return res.status(404).send('게시물을 찾을 수 없습니다.');
        }

        res.render('view', { post: posts[0] });
    } catch (error) {
        console.error('Error fetching post:', error);
        res.status(500).send('서버 오류');
    }
});

app.get('/write', (req, res) => {
    res.render('write', { post: null });
});

app.post('/write', async (req, res) => {
    const { title, content } = req.body;
    if (!title || !content) {
        return res.status(400).send('제목과 내용을 모두 입력해주세요.');
    }
    try {
        const [result] = await pool.query('INSERT INTO posts (title, content) VALUES (?, ?)', [title, content]);
        res.redirect(`/post/${result.insertId}`);
    } catch (error) {
        console.error('Error adding post:', error);
        res.status(500).send('서버 오류');
    }
});

app.get('/edit/:id', async (req, res) => {
    const postId = req.params.id;
    try {
        const [posts] = await pool.query('SELECT * FROM posts WHERE id = ?', [postId]);
        if (posts.length === 0) {
            return res.status(404).send('게시물을 찾을 수 없습니다.');
        }
        res.render('write', { post: posts[0] });
    } catch (error) {
        console.error('Error fetching post for edit:', error);
        res.status(500).send('서버 오류');
    }
});

app.post('/edit/:id', async (req, res) => {
    const postId = req.params.id;
    const { title, content } = req.body;
    if (!title || !content) {
        return res.status(400).send('제목과 내용을 모두 입력해주세요.');
    }
    try {
        await pool.query('UPDATE posts SET title = ?, content = ? WHERE id = ?', [title, content, postId]);
        res.redirect(`/post/${postId}`);
    } catch (error) {
        console.error('Error updating post:', error);
        res.status(500).send('서버 오류');
    }
});

app.post('/delete/:id', async (req, res) => {
    const postId = req.params.id;
    try {
        await pool.query('DELETE FROM posts WHERE id = ?', [postId]);
        res.redirect('/');
    } catch (error) {
        console.error('Error deleting post:', error);
        res.status(500).send('서버 오류');
    }
});

app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});