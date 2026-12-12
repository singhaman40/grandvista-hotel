
const QRCode = require("qrcode");
const path = require("path");
const fs = require("fs");

const IP = "192.168.31.91";
const PORT = 5000;

const qrFolder = path.join(__dirname, "qrcodes");

if (!fs.existsSync(qrFolder)) {
    fs.mkdirSync(qrFolder, { recursive: true });
}

async function generateQR() {
    try {
        const result = await fetch("http://localhost:5000/api/tables");
        const tables = await result.json();

        for (const table of tables) {
            const tableNumber = table.table_number;
            const url = `http://${IP}:${PORT}/menu.html?table=${tableNumber}`;

            const filePath = path.join(qrFolder, `${tableNumber}.png`);

            await QRCode.toFile(filePath, url, {
                width: 500,
                margin: 2
            });

            console.log(`QR generated: ${tableNumber}`);
        }

        console.log("All table QR codes generated!");
    } catch (error) {
        console.error("QR Error:", error.message);
    }
}

generateQR();
