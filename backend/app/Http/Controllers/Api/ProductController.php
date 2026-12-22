<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProductRequest;
use App\Http\Requests\UpdateProductRequest;
use App\Http\Requests\UploadProductImagesRequest;
use App\Models\Product;
use App\Models\ProductImage;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    private const MAX_IMAGES_PER_PRODUCT = 5;

    public function __construct(
        private readonly AuditLogService $auditLogService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $authenticatedUser = $request->user();
        $canViewCost = $authenticatedUser->hasPermission('products.cost_view')
            || $authenticatedUser->hasPermission('products.manage');

        $products = Product::query()
            ->with('images')
            ->orderBy('name')
            ->get();

        if (! $canViewCost) {
            $products->makeHidden('purchase_price');
        }

        return response()->json([
            'products' => $products,
        ]);
    }

    public function store(StoreProductRequest $request): JsonResponse
    {
        $authenticatedUser = $request->user();

        $product = DB::transaction(function () use ($authenticatedUser, $request): Product {
            $product = Product::query()->create([
                ...$request->validated(),
                'company_id' => $authenticatedUser->company_id,
            ]);

            $this->auditLogService->record(
                action: 'product.created',
                auditable: $product,
                newValues: $product->only(['name', 'sku', 'barcode', 'selling_price', 'stock_quantity', 'gst_percent']),
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $product->load('images');
        });

        return response()->json([
            'message' => 'Product created successfully.',
            'product' => $product,
        ], 201);
    }

    public function update(UpdateProductRequest $request, int $id): JsonResponse
    {
        $authenticatedUser = $request->user();
        $validatedInput = $request->validated();

        $product = DB::transaction(function () use ($authenticatedUser, $validatedInput, $id): Product {
            $product = Product::query()->lockForUpdate()->findOrFail($id);
            $previousValues = $product->only(array_keys($validatedInput));

            $product->fill($validatedInput);
            $product->save();

            $this->auditLogService->record(
                action: 'product.updated',
                auditable: $product,
                oldValues: $previousValues,
                newValues: $product->only(array_keys($validatedInput)),
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $product->load('images');
        });

        return response()->json([
            'message' => 'Product updated successfully.',
            'product' => $product,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $authenticatedUser = $request->user();

        DB::transaction(function () use ($authenticatedUser, $id): void {
            $product = Product::query()->lockForUpdate()->findOrFail($id);
            $snapshot = $product->only(['id', 'name', 'barcode', 'stock_quantity']);

            $product->delete();

            $this->auditLogService->record(
                action: 'product.deleted',
                auditable: $product,
                oldValues: $snapshot,
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );
        });

        return response()->json([
            'message' => 'Product deleted successfully.',
        ]);
    }

    public function uploadImages(UploadProductImagesRequest $request, int $id): JsonResponse
    {
        $authenticatedUser = $request->user();
        $uploadedFiles = $request->file('images', []);

        $product = DB::transaction(function () use ($authenticatedUser, $uploadedFiles, $id): Product {
            $product = Product::query()->with('images')->lockForUpdate()->findOrFail($id);
            $existingCount = $product->images->count();

            if ($existingCount + count($uploadedFiles) > self::MAX_IMAGES_PER_PRODUCT) {
                throw ValidationException::withMessages([
                    'images' => ['A product can have a maximum of '.self::MAX_IMAGES_PER_PRODUCT.' images.'],
                ]);
            }

            $relativeDirectory = 'uploads/products/'.$authenticatedUser->company_id;
            $targetDirectory = public_path($relativeDirectory);

            if (! File::isDirectory($targetDirectory)) {
                File::makeDirectory($targetDirectory, 0755, true);
            }

            $hasPrimaryImage = $product->images->contains('is_primary', true);
            $nextSortOrder = (int) ($product->images->max('sort_order') ?? -1) + 1;

            foreach ($uploadedFiles as $uploadedFile) {
                $extension = strtolower($uploadedFile->getClientOriginalExtension() ?: 'jpg');
                $filename = Str::uuid()->toString().'.'.$extension;
                $uploadedFile->move($targetDirectory, $filename);

                ProductImage::query()->create([
                    'company_id' => $authenticatedUser->company_id,
                    'product_id' => $product->id,
                    'image_path' => $relativeDirectory.'/'.$filename,
                    'is_primary' => ! $hasPrimaryImage,
                    'sort_order' => $nextSortOrder,
                ]);

                $hasPrimaryImage = true;
                $nextSortOrder++;
            }

            $this->auditLogService->record(
                action: 'product.images_uploaded',
                auditable: $product,
                newValues: ['uploaded_count' => count($uploadedFiles)],
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $product->load('images');
        });

        return response()->json([
            'message' => 'Product images uploaded successfully.',
            'product' => $product,
        ], 201);
    }

    public function setPrimaryImage(Request $request, int $id, int $imageId): JsonResponse
    {
        $authenticatedUser = $request->user();

        $product = DB::transaction(function () use ($authenticatedUser, $id, $imageId): Product {
            $product = Product::query()->lockForUpdate()->findOrFail($id);
            $targetImage = ProductImage::query()
                ->where('product_id', $product->id)
                ->findOrFail($imageId);

            ProductImage::query()
                ->where('product_id', $product->id)
                ->update(['is_primary' => false]);

            $targetImage->is_primary = true;
            $targetImage->save();

            $this->auditLogService->record(
                action: 'product.primary_image_updated',
                auditable: $product,
                newValues: ['primary_image_id' => $targetImage->id],
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $product->load('images');
        });

        return response()->json([
            'message' => 'Primary product image updated.',
            'product' => $product,
        ]);
    }

    public function deleteImage(Request $request, int $id, int $imageId): JsonResponse
    {
        $authenticatedUser = $request->user();

        $product = DB::transaction(function () use ($authenticatedUser, $id, $imageId): Product {
            $product = Product::query()->lockForUpdate()->findOrFail($id);
            $targetImage = ProductImage::query()
                ->where('product_id', $product->id)
                ->findOrFail($imageId);

            $wasPrimary = $targetImage->is_primary;
            $absolutePath = public_path($targetImage->image_path);

            $targetImage->delete();

            if (File::exists($absolutePath)) {
                File::delete($absolutePath);
            }

            if ($wasPrimary) {
                $replacementImage = ProductImage::query()
                    ->where('product_id', $product->id)
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->first();

                if ($replacementImage !== null) {
                    $replacementImage->is_primary = true;
                    $replacementImage->save();
                }
            }

            $this->auditLogService->record(
                action: 'product.image_deleted',
                auditable: $product,
                oldValues: ['deleted_image_id' => $imageId],
                companyId: $authenticatedUser->company_id,
                userId: $authenticatedUser->id
            );

            return $product->load('images');
        });

        return response()->json([
            'message' => 'Product image deleted successfully.',
            'product' => $product,
        ]);
    }
}
