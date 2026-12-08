import Product from '../models/Product.js';

import { recordPriceChange } from './productPriceHistoryController.js';

/* =====================================
   GET ALL PRODUCTS
===================================== */

export const getProducts = async (req, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limitParam = req.query.limit;

    const search = req.query.search || '';
    const category = req.query.category || '';

    const query = {};

    if (search) {
      query.$or = [
        {
          name: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          barcode: {
            $regex: search,
            $options: 'i',
          },
        },
        {
          sku: {
            $regex: search,
            $options: 'i',
          },
        },
      ];
    }

    if (category && category !== 'All') {
      query.category = category;
    }

    let products;
    let limit = Number(limitParam || 8);

    if (limitParam === 'all') {
      products = await Product.find(query).sort({
        createdAt: -1,
      });

      limit = products.length || 1;
    } else {
      const skip = (page - 1) * limit;

      products = await Product.find(query)
        .sort({
          createdAt: -1,
        })
        .skip(skip)
        .limit(limit);
    }

    const totalProducts = await Product.countDocuments(query);

    const migratedProducts = await Product.countDocuments({
      ...query,
      migrationComplete: true,
    });

    const remainingProducts = totalProducts - migratedProducts;

    const migrationPercent =
      totalProducts === 0 ? 100 : Math.round((migratedProducts / totalProducts) * 100);

    res.json({
      products,
      page,
      totalPages: Math.ceil(totalProducts / limit),
      totalProducts,
      migratedProducts,
      remainingProducts,
      migrationPercent,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch products.',
    });
  }
};

/* =====================================
   GET SINGLE PRODUCT
===================================== */

export const getProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        message: 'Product not found.',
      });
    }

    res.json(product);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to fetch product.',
    });
  }
};

/* =====================================
   CREATE PRODUCT
===================================== */

export const createProduct = async (req, res) => {
  try {
    let packagingOptions = [];

    if (req.body.packagingOptions) {
      try {
        packagingOptions = JSON.parse(req.body.packagingOptions);
      } catch (err) {
        console.warn('Invalid packagingOptions JSON');
      }
    }

    packagingOptions = packagingOptions.map(pkg => ({
      ...pkg,
      buyingPrice: Number(pkg.buyingPrice || 0),
      price: Number(pkg.price || pkg.sellingPrice || 0),
    }));

    const {
      name,
      category,
      description,
      stock,
      price,
      buyingPrice,
      retailPrice,
      barcode,
      sku,
      brand,
      trackInventory,
      taxable,
      retailVisible,
      websiteVisible,
      sameAsRetailPrice,
      reorderLevel,
      baseUnitName,
      defaultSaleUnit,
    } = req.body;

    /* ===============================
       VALIDATION
    =============================== */

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Product name is required.',
      });
    }

    if (!category?.trim()) {
      return res.status(400).json({
        message: 'Category is required.',
      });
    }

    /* ===============================
       DUPLICATE NAME CHECK
    =============================== */

    const existingProduct = await Product.findOne({
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingProduct) {
      return res.status(400).json({
        message: 'A product with that name already exists.',
      });
    }

    const image = req.file ? req.file.path : null;

    const defaultPackaging =
      packagingOptions.find(p => p.name === defaultSaleUnit) ||
      packagingOptions.find(p => p.piecesPerUnit === 1);

    const retailSellingPrice = defaultPackaging
      ? Number(defaultPackaging.price)
      : Number(retailPrice || 0);

    const websitePrice =
      sameAsRetailPrice === 'true' ? retailSellingPrice : Number(price || 0);

    /* ===============================
       CREATE PRODUCT
    =============================== */

    const product = await Product.create({
      name: name.trim(),
      category: category.trim(),
      description: description || '',

      stock: Number(stock || 0),

      // Website
      price: websitePrice,

      // Retail
      buyingPrice: Number(buyingPrice || 0),
      retailPrice: retailSellingPrice,

      barcode: barcode?.trim() || undefined,

      sku: sku || '',
      brand: brand || '',

      trackInventory: trackInventory !== undefined ? trackInventory === 'true' : true,

      taxable: taxable !== undefined ? taxable === 'true' : true,

      retailVisible: retailVisible !== undefined ? retailVisible === 'true' : true,

      websiteVisible: websiteVisible !== undefined ? websiteVisible === 'true' : true,

      sameAsRetailPrice:
        sameAsRetailPrice !== undefined ? sameAsRetailPrice === 'true' : true,

      reorderLevel: Number(reorderLevel || 5),

      baseUnitName: baseUnitName || 'piece',

      defaultSaleUnit: defaultSaleUnit || null,

      packagingOptions,

      image,

      createdFromWebsite: false,

      retailSetupComplete: true,

      status: 'ACTIVE',
    });

    res.status(201).json(product);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to create product.',
    });
  }
};

/* =====================================
   UPDATE PRODUCT
===================================== */

export const updateProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        message: 'Product not found.',
      });
    }

    /*
      IMPORTANT:
      Capture the old values BEFORE changing
      anything on the product document.
    */

    const oldBuyingPrice = Number(product.buyingPrice || 0);

    const oldRetailPrice = Number(product.retailPrice || 0);

    const oldPackagingOptions = Array.isArray(product.packagingOptions)
      ? product.packagingOptions.map(pkg => ({
          name: pkg.name || '',
          buyingPrice: Number(pkg.buyingPrice || 0),
          price: Number(pkg.price || pkg.sellingPrice || 0),
        }))
      : [];

    let packagingOptions = product.packagingOptions;

    if (req.body.packagingOptions) {
      try {
        packagingOptions = JSON.parse(req.body.packagingOptions);
      } catch (err) {
        console.warn('Invalid packagingOptions JSON');
      }
    }

    packagingOptions = packagingOptions.map(pkg => ({
      ...pkg,
      buyingPrice: Number(pkg.buyingPrice || 0),
      price: Number(pkg.price || pkg.sellingPrice || 0),
    }));

    const {
      name,
      category,
      description,
      stock,
      price,
      buyingPrice,
      retailPrice,
      barcode,
      sku,
      brand,
      trackInventory,
      taxable,
      retailVisible,
      websiteVisible,
      sameAsRetailPrice,
      reorderLevel,
      baseUnitName,
      defaultSaleUnit,
    } = req.body;

    /* ===============================
       VALIDATION
    =============================== */

    if (!name?.trim()) {
      return res.status(400).json({
        message: 'Product name is required.',
      });
    }

    if (!category?.trim()) {
      return res.status(400).json({
        message: 'Category is required.',
      });
    }

    /* ===============================
       DUPLICATE NAME CHECK
    =============================== */

    const existingProduct = await Product.findOne({
      _id: {
        $ne: product._id,
      },
      name: {
        $regex: `^${name.trim()}$`,
        $options: 'i',
      },
    });

    if (existingProduct) {
      return res.status(400).json({
        message: 'Another product with that name already exists.',
      });
    }

    /* ===============================
       CALCULATE NEW PRICES
    =============================== */

    const defaultPackaging =
      packagingOptions.find(
        p => p.name === (defaultSaleUnit || product.defaultSaleUnit)
      ) || packagingOptions.find(p => p.piecesPerUnit === 1);

    const retailSellingPrice = defaultPackaging
      ? Number(defaultPackaging.price)
      : Number(retailPrice || 0);

    const websitePrice =
      sameAsRetailPrice === 'true' ? retailSellingPrice : Number(price || 0);

    const newBuyingPrice = Number(buyingPrice || 0);

    const newRetailPrice = Number(retailSellingPrice || 0);

    /* ===============================
       RECORD BASE PRICE CHANGES
    =============================== */

    if (oldBuyingPrice !== newBuyingPrice) {
      await recordPriceChange({
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        uom: product.baseUnitName || 'Base Unit',
        fieldChanged: 'buyingPrice',
        oldValue: oldBuyingPrice,
        newValue: newBuyingPrice,
        source: 'PRODUCT_EDIT',
        referenceId: product._id.toString(),
        reason: 'Product price edited',
        changedBy: req.user._id,
      });
    }

    if (oldRetailPrice !== newRetailPrice) {
      await recordPriceChange({
        productId: product._id,
        productName: product.name,
        sku: product.sku,
        uom: product.baseUnitName || 'Base Unit',
        fieldChanged: 'sellingPrice',
        oldValue: oldRetailPrice,
        newValue: newRetailPrice,
        source: 'PRODUCT_EDIT',
        referenceId: product._id.toString(),
        reason: 'Product price edited',
        changedBy: req.user._id,
      });
    }

    /* ===============================
       RECORD PACKAGING UOM CHANGES
    =============================== */

    /*
      Match packaging options by UOM name.
      This allows us to detect:
      - buying price changes
      - selling price changes
      - newly added UOM prices
      - existing UOM price edits
    */

    const oldPackagingMap = new Map();

    oldPackagingOptions.forEach(pkg => {
      oldPackagingMap.set(String(pkg.name).trim().toLowerCase(), pkg);
    });

    for (const newPkg of packagingOptions) {
      const uom = String(newPkg.name || '').trim();

      if (!uom) {
        continue;
      }

      const key = uom.toLowerCase();

      const oldPkg = oldPackagingMap.get(key);

      /*
        New UOM.
        There is no previous price,
        so we do not create a "change"
        record from zero.
      */

      if (!oldPkg) {
        continue;
      }

      const oldPkgBuying = Number(oldPkg.buyingPrice || 0);

      const newPkgBuying = Number(newPkg.buyingPrice || 0);

      const oldPkgSelling = Number(oldPkg.price || 0);

      const newPkgSelling = Number(newPkg.price || 0);

      if (oldPkgBuying !== newPkgBuying) {
        await recordPriceChange({
          productId: product._id,

          productName: product.name,

          sku: product.sku,

          uom,

          fieldChanged: 'buyingPrice',

          oldValue: oldPkgBuying,

          newValue: newPkgBuying,

          source: 'PRODUCT_EDIT',

          referenceId: product._id.toString(),

          reason: `Packaging UOM price edited (${uom})`,

          changedBy: req.user._id,
        });
      }

      if (oldPkgSelling !== newPkgSelling) {
        await recordPriceChange({
          productId: product._id,

          productName: product.name,

          sku: product.sku,

          uom,

          fieldChanged: 'sellingPrice',

          oldValue: oldPkgSelling,

          newValue: newPkgSelling,

          source: 'PRODUCT_EDIT',

          referenceId: product._id.toString(),

          reason: `Packaging UOM price edited (${uom})`,

          changedBy: req.user._id,
        });
      }
    }

    /* ===============================
       UPDATE PRODUCT FIELDS
    =============================== */

    product.name = name.trim();

    product.category = category.trim();

    product.description = description || '';

    product.stock = Number(stock || 0);

    // Website
    product.price = websitePrice;

    // Retail
    product.buyingPrice = newBuyingPrice;

    product.retailPrice = newRetailPrice;

    product.barcode = barcode?.trim() || undefined;

    product.sku = sku || '';

    product.brand = brand || '';

    product.trackInventory =
      trackInventory !== undefined ? trackInventory === 'true' : true;

    product.taxable = taxable !== undefined ? taxable === 'true' : true;

    product.retailVisible = retailVisible !== undefined ? retailVisible === 'true' : true;

    product.websiteVisible =
      websiteVisible !== undefined ? websiteVisible === 'true' : true;

    product.sameAsRetailPrice =
      sameAsRetailPrice !== undefined ? sameAsRetailPrice === 'true' : true;

    product.reorderLevel = Number(reorderLevel || 5);

    product.baseUnitName = baseUnitName || 'piece';

    product.defaultSaleUnit = defaultSaleUnit || null;

    product.packagingOptions = packagingOptions;

    if (req.file) {
      product.image = req.file.path;
    }

    /*
      Product has now been repaired
      using the new editor.
    */
    product.migrationComplete = true;

    await product.save();

    res.json(product);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to update product.',
    });
  }
};

/* =====================================
   DELETE PRODUCT
===================================== */

export const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        message: 'Product not found.',
      });
    }

    await product.deleteOne();

    res.json({
      message: 'Product deleted successfully.',
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: 'Failed to delete product.',
    });
  }
};
