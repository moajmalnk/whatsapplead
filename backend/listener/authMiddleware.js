const jwt = require('jsonwebtoken');

const SECRET_KEY = '09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7'; // Match with FastAPI's secret

function authenticateJWT(req, res, next) {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];

        jwt.verify(token, SECRET_KEY, (err, user) => {
            if (err) {
                return res.sendStatus(403); // Invalid token
            }
            req.user = user; // attach decoded user to request
            next();
        });
    } else {
        res.sendStatus(401); // No token
    }
}

module.exports = authenticateJWT;
