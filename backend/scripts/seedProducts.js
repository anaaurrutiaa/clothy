require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');

const products = [
    // Camisetas
    ['Camiseta básica blanca', 'Camisetas', 299, 'camiseta', 'Blanco'],
    ['Camiseta negra', 'Camisetas', 299, 'camiseta_negra', 'Negro'],
    ['Camiseta oversize verde', 'Camisetas', 349, 'camiseta_verde', 'Verde'],
    ['Camiseta estampada', 'Camisetas', 399, 'camiseta_estampada', 'Blanco'],

    // Pantalones
    ['Jeans rectos azules', 'Pantalones', 699, 'jeans', 'Azul'],
    ['Jeans negros', 'Pantalones', 749, 'jeans_negros', 'Negro'],
    ['Pantalón cargo beige', 'Pantalones', 799, 'cargo_beige', 'Beige'],
    ['Pantalón deportivo', 'Pantalones', 499, 'pantalon_deportivo', 'Gris'],

    // Chaquetas
    ['Chaqueta oversize beige', 'Chaquetas', 899, 'chaqueta', 'Beige'],
    ['Chaqueta de mezclilla', 'Chaquetas', 999, 'chaqueta_mezclilla', 'Azul'],
    ['Chaqueta bomber negra', 'Chaquetas', 1099, 'bomber_negra', 'Negro'],
    ['Chaqueta verde', 'Chaquetas', 899, 'chaqueta_verde', 'Verde'],

    // Sudaderas
    ['Sudadera gris', 'Sudaderas', 549, 'sudadera', 'Gris'],
    ['Sudadera negra', 'Sudaderas', 599, 'sudadera_negra', 'Negro'],
    ['Sudadera azul', 'Sudaderas', 599, 'sudadera_azul', 'Azul'],
    ['Sudadera beige', 'Sudaderas', 649, 'sudadera_beige', 'Beige']
];

async function seed() {
 try {
  await connectDB(); await Category.init();
  for (const [name, category, price, image, color] of products) {
   const c = await Category.findOneAndUpdate({name:category}, {$setOnInsert:{name:category}}, {upsert:true,new:true});
   if (!await Product.exists({name})) await Product.create({name,description:name,price,categoryId:c._id,images:[`assets/img/${image}.jpg`],variants:['S','M','L','XL'].map(size=>({size,color,stock:10}))});
  }
  console.log('Catálogo inicial preparado');
 } catch(error) { console.error(error.message); process.exitCode=1; }
 finally { await mongoose.disconnect(); }
}
seed();
