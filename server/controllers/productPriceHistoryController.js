import ProductPriceHistory from '../models/ProductPriceHistory.js';
import Product from '../models/Product.js';

/* =====================================
   INTERNAL: RECORD PRICE CHANGE
===================================== */

export const recordPriceChange = async ({
  productId,
  productName,
  sku,
  uom,
  fieldChanged,
  oldValue,
  newValue,
  source,
  referenceId = '',
  reason = '',
  changedBy,
  session = null,
}) => {
  /*
    Do not create useless history records
    when the price has not actually changed.
  */
  if (Number(oldValue) === Number(newValue)) {
    return null;
  }

  if (!productId) {
    throw new Error('Product price history requires a product.');
  }

  if (!changedBy) {
    throw new Error('Product price history requires the user who made the change.');
  }

  const historyData = {
    product: productId,
    productName: productName || '',
    sku: sku || '',
    uom: uom || '',
    fieldChanged,
    oldValue: Number(oldValue || 0),
    newValue: Number(newValue || 0),
    source,
    referenceId: referenceId || '',
    reason: reason || '',
    changedBy,
    changedAt: new Date(),
  };

  if (session) {
    const [history] = await ProductPriceHistory.create([historyData], { session });

    return history;
  }

  return ProductPriceHistory.create(historyData);
};
/* =====================================
   GET PRODUCT PRICE HISTORY
===================================== */

export const getProductPriceHistory = async (req, res) => {
  try {
    const { productId } = req.params;

    const product = await Product.findById(productId)
      .select('name sku barcode packagingOptions buyingPrice sellingPrice')
      .lean();

    if (!product) {
      return res.status(404).json({
        message: 'Product not found.',
      });
    }

    const history = await ProductPriceHistory.find({
      product: productId,
    })
      .populate('changedBy', 'username email')
      .sort({
        changedAt: -1,
      })
      .lean();

    res.json({
      product,
      history,
    });
  } catch (err) {
    console.error('Get product price history error:', err);

    res.status(500).json({
      message: 'Failed to load product price history.',
    });
  }
};

/* =====================================
   GET ALL PRICE CHANGES
   Used by Product Report
===================================== */

export const getPriceHistoryReport = async (req, res) => {
  try {
    const { from, to, productId, fieldChanged, source, changedBy, search } = req.query;

    const query = {};

    /* =====================================
         PRODUCT FILTER
      ===================================== */

    if (productId) {
      query.product = productId;
    }

    /* =====================================
         PRICE FIELD FILTER
      ===================================== */

    if (fieldChanged) {
      query.fieldChanged = fieldChanged;
    }

    /* =====================================
         SOURCE FILTER
      ===================================== */

    if (source) {
      query.source = source;
    }

    /* =====================================
         USER FILTER
      ===================================== */

    if (changedBy) {
      query.changedBy = changedBy;
    }

    /* =====================================
         DATE RANGE
      ===================================== */

    if (from || to) {
      const changedAt = {};

      if (from) {
        const [year, month, day] = String(from).split('-').map(Number);

        const fromDate = new Date(year, month - 1, day);

        fromDate.setHours(0, 0, 0, 0);

        changedAt.$gte = fromDate;
      }

      if (to) {
        const [year, month, day] = String(to).split('-').map(Number);

        const toDate = new Date(year, month - 1, day);

        toDate.setHours(0, 0, 0, 0);

        toDate.setDate(toDate.getDate() + 1);

        changedAt.$lt = toDate;
      }

      query.changedAt = changedAt;
    }

    /* =====================================
         PRODUCT SEARCH
      ===================================== */

    if (search) {
      const regex = new RegExp(String(search).trim(), 'i');

      const matchingProducts = await Product.find({
        $or: [
          {
            name: regex,
          },
          {
            sku: regex,
          },
          {
            barcode: regex,
          },
        ],
      }).select('_id');

      const matchingIds = matchingProducts.map(product => product._id);

      if (matchingIds.length === 0) {
        return res.json({
          count: 0,
          history: [],
        });
      }

      query.product = {
        $in: matchingIds,
      };
    }

    const history = await ProductPriceHistory.find(query)
      .populate('product', 'name sku barcode')
      .populate('changedBy', 'username email')
      .sort({
        changedAt: -1,
      })
      .lean();

    res.json({
      count: history.length,
      history,
    });
  } catch (err) {
    console.error('Product price history report error:', err);

    res.status(500).json({
      message: 'Failed to generate product price history report.',
    });
  }
};
