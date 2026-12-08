'use client';

import { useEffect, useState } from 'react';

import { Category } from '@/types/category';
import { Product, ProductFormData } from '@/types/product';
import Link from 'next/link';
import { getCategories } from '@/services/categoryService';

interface Props {
  initialValues?: Product;

  loading?: boolean;

  onSubmit: (values: ProductFormData) => void | Promise<void>;
}

export default function ProductForm({ initialValues, loading = false, onSubmit }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);

  /* =========================
     GENERAL
  ========================= */

  const [name, setName] = useState(initialValues?.name || '');

  const [category, setCategory] = useState(initialValues?.category || '');

  const [brand, setBrand] = useState(initialValues?.brand || '');

  const [description, setDescription] = useState(initialValues?.description || '');

  /* =========================
     PRICING
  ========================= */

  const [buyingPrice, setBuyingPrice] = useState(initialValues?.buyingPrice || 0);

  const [retailPrice, setRetailPrice] = useState(initialValues?.retailPrice || 0);

  const [websitePrice, setWebsitePrice] = useState(initialValues?.price || 0);

  const [sameAsRetailPrice, setSameAsRetailPrice] = useState(
    initialValues?.sameAsRetailPrice ?? true
  );

  const minimumSellingPrice = buyingPrice + 5;

  /* =========================
     INVENTORY
  ========================= */

  const [stock, setStock] = useState(initialValues?.stock || 0);

  const [barcode, setBarcode] = useState(initialValues?.barcode || '');

  const [sku, setSku] = useState(initialValues?.sku || '');

  const [reorderLevel, setReorderLevel] = useState(initialValues?.reorderLevel || 5);

  /* =========================
     OPTIONS
  ========================= */

  const [trackInventory, setTrackInventory] = useState(
    initialValues?.trackInventory ?? true
  );

  const [taxable, setTaxable] = useState(initialValues?.taxable ?? true);

  const [retailVisible, setRetailVisible] = useState(
    initialValues?.retailVisible ?? true
  );

  const [websiteVisible, setWebsiteVisible] = useState(
    initialValues?.websiteVisible ?? true
  );

  const [active, setActive] = useState(initialValues?.active ?? true);

  const [image, setImage] = useState<File | null>(null);

  const UOM_OPTIONS = [
    'Pcs',
    'Pkt',
    'Dozen',
    'Gross',
    'Outer',
    'Carton',
    'Bale',
    'Kg(s)',
    'Other',
  ];
  const [baseUnitName, setBaseUnitName] = useState(initialValues?.baseUnitName || '');

  const [defaultSaleUnit, setDefaultSaleUnit] = useState(
    initialValues?.defaultSaleUnit || ''
  );

  const [packagingOptions, setPackagingOptions] = useState(
    initialValues?.packagingOptions || []
  );

  const [newPackaging, setNewPackaging] = useState({
    name: '',
    piecesPerUnit: '',

    buyingPrice: '',
    sellingPrice: '',
  });

  const [editingPackagingIndex, setEditingPackagingIndex] = useState<number | null>(null);
  const [initializing, setInitializing] = useState(true);
  useEffect(() => {
    if (!initialValues) return;

    let product = { ...initialValues };

    console.log('Original packaging', JSON.stringify(product.packagingOptions, null, 2));

    const legacyBase = product.packagingOptions?.find(
      p => p.piecesPerUnit === 1 && p.name !== 'piece'
    );

    if (product.baseUnitName === 'piece' && legacyBase) {
      product = {
        ...product,
        baseUnitName: legacyBase.name,
        defaultSaleUnit: product.defaultSaleUnit || legacyBase.name,
        packagingOptions: product.packagingOptions.filter(p => p.name !== 'piece'),
      };

      setBaseUnitName(product.baseUnitName);
      setDefaultSaleUnit(product.defaultSaleUnit);
      setPackagingOptions(product.packagingOptions);
    }

    product.packagingOptions = product.packagingOptions?.map(pkg => ({
      ...pkg,
      sellingPrice:
        Number(pkg.sellingPrice || 0) === 0
          ? Number(pkg.price || 0)
          : Number(pkg.sellingPrice),

      buyingPrice: Number(pkg.buyingPrice || 0),
    }));

    const baseUnit =
      product.packagingOptions?.find(p => p.name === product.baseUnitName) ||
      product.packagingOptions?.find(p => p.piecesPerUnit === 1);

    if (baseUnit) {
      setBuyingPrice(Number(baseUnit.buyingPrice || 0));
      setRetailPrice(Number(baseUnit.sellingPrice || baseUnit.price || 0));
    } else {
      setBuyingPrice(Number(product.buyingPrice || 0));
      setRetailPrice(Number(product.retailPrice || 0));
    }

    setWebsitePrice(Number(product.price || 0));

    console.log('FINAL PRODUCT', product);

    console.log('FINAL PACKAGING', product.packagingOptions);

    console.log('FINAL BASE', product.baseUnitName);

    setInitializing(false);
  }, [initialValues]);

  useEffect(() => {
    async function loadCategories() {
      try {
        const data = await getCategories();

        setCategories(data.filter(category => category.active));
      } catch (err) {
        console.error(err);
      }
    }

    loadCategories();
  }, []);

  useEffect(() => {
    if (sameAsRetailPrice) {
      setWebsitePrice(retailPrice);
    }
  }, [retailPrice, sameAsRetailPrice]);

  useEffect(() => {
    if (initializing || !baseUnitName) return;

    setPackagingOptions(prev => {
      const updated = [...prev];

      const index = updated.findIndex(p => p.name === baseUnitName);

      if (index >= 0) {
        updated[index] = {
          ...updated[index],

          name: baseUnitName,
          piecesPerUnit: 1,

          buyingPrice: Number(buyingPrice),
          sellingPrice: Number(retailPrice),
          price: Number(retailPrice),

          defaultForSale: defaultSaleUnit === baseUnitName,
        };
      } else {
        updated.unshift({
          name: baseUnitName,
          piecesPerUnit: 1,

          buyingPrice: Number(buyingPrice),
          sellingPrice: Number(retailPrice),

          price: Number(retailPrice),

          minQty: 1,
          qtyStep: 1,
          maxQty: 0,

          defaultForSale: defaultSaleUnit === baseUnitName,
          sellable: true,
          customName: '',
        });
      }

      return updated;
    });
  }, [buyingPrice, retailPrice, baseUnitName, defaultSaleUnit]);

  console.log('Base Unit:', baseUnitName);

  console.log('Packaging:', JSON.stringify(packagingOptions, null, 2));

  console.log('Initial Values:', JSON.stringify(initialValues, null, 2));

  return (
    <form
      className="space-y-8"
      onSubmit={e => {
        e.preventDefault();

        if (!name.trim()) {
          alert('Product name is required.');
          return;
        }

        if (!category) {
          alert('Please select a category.');
          return;
        }

        if (retailPrice < minimumSellingPrice) {
          alert(`Retail price cannot be below KES ${minimumSellingPrice}.`);
          return;
        }
        if (buyingPrice > retailPrice) {
          alert('Buying price cannot exceed retail price.');
          return;
        }

        onSubmit({
          name,
          category,
          description,

          stock,
          reorderLevel,
          trackInventory,

          price: websitePrice,
          websiteVisible,
          sameAsRetailPrice,

          buyingPrice,
          retailPrice,

          barcode,
          sku,
          brand,

          taxable,
          retailVisible,
          active,

          baseUnitName,
          defaultSaleUnit,
          packagingOptions,

          image,
        });
      }}
    >
      {/* =========================
      GENERAL INFORMATION
  ========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">General Information</h2>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block font-medium">Product Name *</label>

            <input
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
              placeholder="Enter product name"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Category *</label>

            <select
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            >
              <option value="">Select Category</option>

              {categories.map(cat => (
                <option key={cat._id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block font-medium">Brand</label>

            <input
              value={brand}
              onChange={e => setBrand(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
              placeholder="Optional"
            />
          </div>
        </div>
      </div>

      {/* =========================
      PRICING
  ========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">Pricing</h2>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block font-medium">Buying Price *</label>

            <input
              type="number"
              min="0"
              step="0.01"
              value={buyingPrice === 0 ? '' : buyingPrice}
              placeholder="0"
              onChange={e => setBuyingPrice(Number(e.target.value) || 0)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Minimum Selling Price</label>

            <input
              readOnly
              value={minimumSellingPrice}
              className="w-full rounded-lg border bg-gray-100 px-4 py-3 text-gray-600"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Retail Price *</label>

            <input
              type="number"
              min={minimumSellingPrice}
              step="0.01"
              value={retailPrice === 0 ? '' : retailPrice}
              placeholder="0"
              onChange={e => setRetailPrice(Number(e.target.value) || 0)}
              className={`w-full rounded-lg border px-4 py-3 ${
                retailPrice < minimumSellingPrice ? 'border-red-500' : ''
              }`}
            />

            {retailPrice < minimumSellingPrice && (
              <p className="mt-2 text-sm text-red-600">
                Retail price cannot be below KES {minimumSellingPrice}.
              </p>
            )}
          </div>

          <div>
            <label className="mb-2 block font-medium">Website Price</label>

            <input
              type="number"
              disabled={sameAsRetailPrice}
              min="0"
              value={websitePrice === 0 ? '' : websitePrice}
              placeholder="0"
              onChange={e => setWebsitePrice(Number(e.target.value) || 0)}
              className={`w-full rounded-lg border px-4 py-3 ${
                sameAsRetailPrice ? 'bg-gray-100 text-gray-500' : ''
              }`}
            />
            <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={sameAsRetailPrice}
                onChange={e => setSameAsRetailPrice(e.target.checked)}
              />
              Same as Retail Price
            </label>
          </div>
        </div>
      </div>

      {/* =========================
      INVENTORY
  ========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">Inventory</h2>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block font-medium">SKU</label>

            <input
              value={sku}
              onChange={e => setSku(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
              placeholder="Optional"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Barcode</label>

            <input
              value={barcode}
              onChange={e => setBarcode(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
              placeholder="Optional"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Opening Stock</label>

            <input
              type="number"
              min="0"
              value={stock === 0 ? '' : stock}
              placeholder="0"
              onChange={e => setStock(Number(e.target.value) || 0)}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">Reorder Level</label>

            <input
              type="number"
              min="0"
              value={reorderLevel}
              onChange={e => setReorderLevel(Number(e.target.value))}
              className="w-full rounded-lg border px-4 py-3"
            />
          </div>
        </div>
      </div>

      {/* =========================
    PACKAGING / UoM
========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">Packaging / Units (UoM)</h2>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <label className="mb-2 block font-medium">Base Selling Unit *</label>

            <select
              value={baseUnitName}
              disabled={false}
              onChange={e => {
                const unit = e.target.value;

                setBaseUnitName(unit);

                if (!defaultSaleUnit) {
                  setDefaultSaleUnit(unit);
                }

                if (!initialValues) {
                  setPackagingOptions([
                    {
                      name: unit,
                      piecesPerUnit: 1,

                      minQty: 1,
                      qtyStep: 1,
                      maxQty: 0,

                      buyingPrice: Number(buyingPrice),
                      sellingPrice: Number(retailPrice),
                      price: Number(retailPrice),

                      defaultForSale: true,
                      sellable: true,
                      customName: '',
                    },
                  ]);
                }
              }}
              className="w-full rounded-lg border px-4 py-3"
            >
              <option value="">Select Base Unit</option>

              {UOM_OPTIONS.map(unit => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>

            <p className="mt-2 text-sm text-gray-500">
              This is the smallest sellable unit. Changing it updates the base packaging
              automatically.
            </p>
          </div>

          <div>
            <label className="mb-2 block font-medium">Default Selling Unit</label>

            <select
              value={defaultSaleUnit}
              onChange={e => setDefaultSaleUnit(e.target.value)}
              className="w-full rounded-lg border px-4 py-3"
            >
              <option value="">Select Default Unit</option>

              {Array.from(
                new Set(
                  [baseUnitName, ...packagingOptions.map(option => option.name)].filter(
                    Boolean
                  )
                )
              ).map(unit => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>

            <p className="mt-2 text-sm text-gray-500">
              The unit preselected when selling this product.
            </p>
          </div>
        </div>
        <div className="mt-8 border-t pt-6">
          <h3 className="mb-4 font-semibold">Add Packaging Unit</h3>

          <div className="grid gap-4 md:grid-cols-3">
            <select
              value={newPackaging.name}
              onChange={e =>
                setNewPackaging({
                  ...newPackaging,
                  name: e.target.value,
                })
              }
              className="rounded-lg border px-4 py-3"
            >
              <option value="">Select Unit</option>

              {UOM_OPTIONS.filter(unit => {
                if (unit === baseUnitName) return false;

                return !packagingOptions.some(
                  (p, i) => p.name === unit && i !== editingPackagingIndex
                );
              }).map(unit => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
            <label className="mb-2 block font-medium">
              {newPackaging.name
                ? `${baseUnitName || 'Base Unit'} per ${newPackaging.name}`
                : 'Select a packaging unit first'}
            </label>
            <input
              type="number"
              placeholder={
                newPackaging.name
                  ? `${baseUnitName || 'Base Unit'} per ${newPackaging.name}`
                  : 'Select a packaging unit first'
              }
              value={newPackaging.piecesPerUnit}
              onChange={e =>
                setNewPackaging({
                  ...newPackaging,
                  piecesPerUnit: e.target.value,
                })
              }
              className="rounded-lg border px-4 py-3"
            />

            <input
              type="number"
              placeholder="Buying Price"
              value={newPackaging.buyingPrice}
              onChange={e =>
                setNewPackaging({
                  ...newPackaging,
                  buyingPrice: e.target.value,
                })
              }
              className="rounded-lg border px-4 py-3"
            />
            <input
              type="number"
              placeholder="Selling Price"
              value={newPackaging.sellingPrice}
              onChange={e =>
                setNewPackaging({
                  ...newPackaging,
                  sellingPrice: e.target.value,
                })
              }
              className="rounded-lg border px-4 py-3"
            />
          </div>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => {
                if (
                  !newPackaging.name ||
                  !newPackaging.piecesPerUnit ||
                  !newPackaging.sellingPrice
                ) {
                  alert('Complete all packaging fields.');
                  return;
                }

                const pieces = Number(newPackaging.piecesPerUnit);

                const buying = Number(newPackaging.buyingPrice || 0);
                const selling = Number(newPackaging.sellingPrice || 0);

                if (buying > selling) {
                  alert('Buying price cannot exceed selling price.');
                  return;
                }

                const editingBaseUnit =
                  editingPackagingIndex !== null &&
                  packagingOptions[editingPackagingIndex]?.piecesPerUnit === 1;

                if (!editingBaseUnit && pieces <= 1) {
                  alert('Package must contain more than 1 base unit.');
                  return;
                }

                const duplicate = packagingOptions.find(
                  (option, i) =>
                    option.piecesPerUnit === pieces && i !== editingPackagingIndex
                );

                if (duplicate) {
                  alert('Another packaging unit already uses this quantity.');
                  return;
                }
                if (editingPackagingIndex !== null) {
                  const updated = [...packagingOptions];

                  updated[editingPackagingIndex] = {
                    ...updated[editingPackagingIndex],
                    name: newPackaging.name,
                    piecesPerUnit: Number(newPackaging.piecesPerUnit),

                    buyingPrice: Number(newPackaging.buyingPrice),
                    sellingPrice: Number(newPackaging.sellingPrice),
                    price: Number(newPackaging.sellingPrice),
                  };

                  updated.sort((a, b) => a.piecesPerUnit - b.piecesPerUnit);

                  setPackagingOptions(updated);
                  const baseUnit = updated.find(p => p.piecesPerUnit === 1);

                  if (baseUnit) {
                    setBuyingPrice(Number(baseUnit.buyingPrice || 0));
                    setRetailPrice(Number(baseUnit.sellingPrice || baseUnit.price || 0));
                  }

                  const defaultUnit =
                    updated.find(p => p.name === defaultSaleUnit) || baseUnit;

                  if (defaultUnit) {
                    setWebsitePrice(
                      Number(defaultUnit.sellingPrice || defaultUnit.price || 0)
                    );
                  }
                  setEditingPackagingIndex(null);
                } else {
                  const updatedPackaging = {
                    name: newPackaging.name,
                    piecesPerUnit: Number(newPackaging.piecesPerUnit),

                    minQty: 1,
                    qtyStep: 1,
                    maxQty: 0,

                    buyingPrice: Number(newPackaging.buyingPrice),
                    sellingPrice: Number(newPackaging.sellingPrice),
                    price: Number(newPackaging.sellingPrice),

                    defaultForSale: false,
                    sellable: true,
                    customName: '',
                  };

                  const updated = [...packagingOptions, updatedPackaging];

                  updated.sort((a, b) => a.piecesPerUnit - b.piecesPerUnit);

                  setPackagingOptions(updated);

                  const baseUnit = updated.find(p => p.piecesPerUnit === 1);

                  if (baseUnit) {
                    setBuyingPrice(Number(baseUnit.buyingPrice || 0));
                    setRetailPrice(Number(baseUnit.sellingPrice || baseUnit.price || 0));
                  }

                  const defaultUnit =
                    updated.find(p => p.name === (defaultSaleUnit || baseUnitName)) ||
                    baseUnit;

                  if (defaultUnit) {
                    setWebsitePrice(
                      Number(defaultUnit.sellingPrice || defaultUnit.price || 0)
                    );
                  }
                }

                setNewPackaging({
                  name: '',
                  piecesPerUnit: '',
                  buyingPrice: '',
                  sellingPrice: '',
                });
              }}
              className="rounded-lg bg-black px-5 py-3 text-white hover:bg-gray-800"
            >
              {editingPackagingIndex !== null ? 'Update UoM' : '+ Add UoM'}
            </button>
            {editingPackagingIndex !== null && (
              <button
                type="button"
                onClick={() => {
                  setEditingPackagingIndex(null);

                  setNewPackaging({
                    name: '',
                    piecesPerUnit: '',
                    buyingPrice: '',
                    sellingPrice: '',
                  });
                }}
                className="rounded-lg border border-gray-300 px-5 py-3 hover:bg-gray-100"
              >
                Cancel
              </button>
            )}
          </div>
          {packagingOptions.length > 0 && (
            <div className="mt-8">
              <h3 className="mb-4 font-semibold">Packaging Added</h3>

              <div className="overflow-x-auto">
                <table className="min-w-full border rounded-lg">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left">Unit</th>
                      <th className="px-4 py-3 text-left">
                        {baseUnitName || 'Base Unit'} in Unit
                      </th>
                      <th className="px-4 py-3 text-left">Price</th>
                      <th className="px-4 py-3 text-center">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {packagingOptions.map((item, index) => (
                      <tr key={index} className="border-t">
                        <td className="px-4 py-3">{item.name}</td>

                        <td className="px-4 py-3">{item.piecesPerUnit}</td>

                        <td className="px-4 py-3">
                          KES {item.sellingPrice ?? item.price}
                        </td>

                        <td className="px-4 py-3 text-center">
                          <div className="flex justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const pkg = item;
                                setNewPackaging({
                                  name: pkg.name,
                                  piecesPerUnit: String(pkg.piecesPerUnit),

                                  buyingPrice: String(pkg.buyingPrice ?? ''),

                                  sellingPrice: String(
                                    pkg.sellingPrice ?? pkg.price ?? ''
                                  ),
                                });

                                setEditingPackagingIndex(
                                  packagingOptions.findIndex(p => p.name === pkg.name)
                                );
                              }}
                              className="rounded bg-blue-100 px-3 py-1 text-blue-700 hover:bg-blue-200"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const actualIndex = packagingOptions.findIndex(
                                  p => p.name === item.name
                                );

                                const updated = packagingOptions.filter(
                                  (_, i) => i !== actualIndex
                                );

                                setPackagingOptions(updated);

                                const defaultUnit =
                                  updated.find(p => p.name === defaultSaleUnit) ||
                                  updated.find(p => p.piecesPerUnit === 1);

                                if (defaultUnit) {
                                  setRetailPrice(
                                    Number(
                                      defaultUnit.sellingPrice || defaultUnit.price || 0
                                    )
                                  );

                                  if (sameAsRetailPrice) {
                                    setWebsitePrice(
                                      Number(
                                        defaultUnit.sellingPrice || defaultUnit.price || 0
                                      )
                                    );
                                  }
                                }
                              }}
                              className="rounded bg-red-100 px-3 py-1 text-red-700 hover:bg-red-200"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =========================
      OPTIONS
  ========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">Options</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={trackInventory}
              onChange={e => setTrackInventory(e.target.checked)}
            />
            Track Inventory
          </label>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={taxable}
              onChange={e => setTaxable(e.target.checked)}
            />
            Taxable
          </label>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={retailVisible}
              onChange={e => setRetailVisible(e.target.checked)}
            />
            Visible in Retail
          </label>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={websiteVisible}
              onChange={e => setWebsiteVisible(e.target.checked)}
            />
            Visible on Website
          </label>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={active}
              onChange={e => setActive(e.target.checked)}
            />
            Active Product
          </label>
        </div>
      </div>

      {/* =========================
    PRODUCT IMAGE
========================= */}

      <div className="rounded-xl bg-white shadow p-6">
        <h2 className="mb-6 text-xl font-semibold">Product Image</h2>

        <input
          type="file"
          accept="image/*"
          onChange={e => setImage(e.target.files?.[0] || null)}
          className="w-full rounded-lg border px-4 py-3"
        />

        {!image && initialValues?.image && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-gray-600">Current Image</p>

            <img
              src={initialValues.image}
              alt={name}
              className="h-32 w-32 rounded-lg border object-contain bg-gray-50"
            />
          </div>
        )}

        {image && <p className="mt-3 text-sm text-green-600">Selected: {image.name}</p>}
      </div>

      {/* =========================
      MORE DETAILS
  ========================= */}

      <details className="rounded-xl bg-white shadow">
        <summary className="cursor-pointer p-6 text-lg font-semibold">
          More Details (Optional)
        </summary>

        <div className="px-6 pb-6">
          <label className="mb-2 block font-medium">Description</label>

          <textarea
            rows={5}
            value={description}
            onChange={e => setDescription(e.target.value)}
            className="w-full rounded-lg border px-4 py-3"
            placeholder="Optional description..."
          />
        </div>
      </details>

      {/* =========================
      ACTIONS
  ========================= */}

      <div className="flex justify-end gap-3">
        <Link
          href="/backoffice/products"
          className="rounded-lg border px-6 py-3 hover:bg-gray-100"
        >
          Cancel
        </Link>

        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-black px-6 py-3 text-white hover:bg-gray-800 disabled:opacity-50"
        >
          {loading
            ? initialValues
              ? 'Updating...'
              : 'Saving...'
            : initialValues
              ? 'Update Product'
              : 'Save Product'}
        </button>
      </div>
    </form>
  );
}
