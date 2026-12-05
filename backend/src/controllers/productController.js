const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const fields = ['name', 'description', 'price', 'categoryId', 'variants', 'images', 'active'];

async function valid(data) {
    if (typeof data.name !== 'string' || !data.name.trim()) return false;
    if (data.description !== undefined && typeof data.description !== 'string') return false;
    if (!Number.isFinite(data.price) || data.price <= 0 || !mongoose.isValidObjectId(data.categoryId) || !await Category.exists({_id: data.categoryId})) return false;
    if (!Array.isArray(data.variants) || !data.variants.length || data.variants.some(v => !v || typeof v.size !== 'string' || !v.size.trim() || typeof v.color !== 'string' || !v.color.trim() || !Number.isInteger(v.stock) || v.stock < 0)) return false;
    if (new Set(data.variants.map(v => JSON.stringify([v.size.trim(),v.color.trim()]))).size !== data.variants.length) return false;
    if (!Array.isArray(data.images) || data.images.some(v => typeof v !== 'string' || !/^assets\/img\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(v))) return false;
    if (typeof data.active !== 'boolean') return false;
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
    try { res.json({data: await Product.find(req.path === '/admin/all' ? {} : {active:true}).populate('categoryId', 'name').sort({name:1})}); } catch(error) { next(error); }
}

async function detail(req,res,next) {
    try {
        const item = await Product.findOne({_id:req.params.id, active:true}).populate('categoryId','name');
        if (!item) return res.status(404).json({message:'Registro no encontrado'});
        res.json({data:item});
    } catch(error) { fail(error,res,next); }
}

async function create(req,res,next) {
    try {
        if (!allowed(req.body)) return res.status(400).json({message:'Campos inválidos'});
        const data = { active:true, images:[], variants:[], ...req.body };
        if (!await valid(data)) return res.status(400).json({message:'Datos inválidos'});
        const item = await Product.create(data);
        res.status(201).json({data:item});
    } catch(error) { fail(error,res,next); }
}

async function update(req,res,next) {
    try {
        if (!allowed(req.body)) return res.status(400).json({message:'Campos inválidos'});
        const item = await Product.findById(req.params.id);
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
        const item = await Product.findById(req.params.id);
        if (!item) return res.status(404).json({message:'Registro no encontrado'});
        item.active = false; await item.save();
        res.json({message:'Registro eliminado'});
    } catch(error) { fail(error,res,next); }
}

module.exports = {list, detail, create, update, remove};
