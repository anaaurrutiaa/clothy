const mongoose = require('mongoose');
const Category = require('../models/Category');
const Product = require('../models/Product');
const fields = ['name', 'description'];

async function valid(data) {
    if (typeof data.name !== 'string' || !data.name.trim()) return false;
    if (data.description !== undefined && typeof data.description !== 'string') return false;
    
    return true;
}
function allowed(body) {
    return body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length > 0 && Object.keys(body).every(key => fields.includes(key));
}
function fail(error, res, next) {
    if (error.code === 11000) return res.status(409).json({message:'Ya existe un registro con ese nombre'});
    if (['ValidationError','CastError'].includes(error.name)) return res.status(400).json({message:'Datos inválidos'});
    next(error);
}
async function list(req,res,next) {
    try { res.json({data: await Category.find().sort({name:1})}); } catch(error) { next(error); }
}
async function detail(req,res,next) {
    try {
        const item = await Category.findOne({_id:req.params.id});
        if (!item) return res.status(404).json({message:'Registro no encontrado'});
        res.json({data:item});
    } catch(error) { fail(error,res,next); }
}
async function create(req,res,next) {
    try {
        if (!allowed(req.body)) return res.status(400).json({message:'Campos inválidos'});
        const data = {  ...req.body };
        if (!await valid(data)) return res.status(400).json({message:'Datos inválidos'});
        const item = await Category.create(data);
        res.status(201).json({data:item});
    } catch(error) { fail(error,res,next); }
}
async function update(req,res,next) {
    try {
        if (!allowed(req.body)) return res.status(400).json({message:'Campos inválidos'});
        const item = await Category.findById(req.params.id);
        if (!item) return res.status(404).json({message:'Registro no encontrado'});
        const data = {...item.toObject(), ...req.body};
        if (!await valid(data)) return res.status(400).json({message:'Datos inválidos'});
        item.set(req.body);
        await item.save();
        res.json({data:item});
    } catch(error) { fail(error,res,next); }
}
async function remove(req,res,next) {
    try {
        const item = await Category.findById(req.params.id);
        if (!item) return res.status(404).json({message:'Registro no encontrado'});
        if (await Product.exists({categoryId: item._id})) return res.status(409).json({message:'La categoría tiene productos asociados'}); await item.deleteOne();
        res.json({message:'Registro eliminado'});
    } catch(error) { fail(error,res,next); }
}
module.exports = {list, detail, create, update, remove};
