<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Company;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ProductImagesAndValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_duplicate_barcode_and_sku_are_blocked_within_same_company(): void
    {
        $companyAlpha = Company::factory()->create();
        $alphaAdmin = User::factory()->admin()->create(['company_id' => $companyAlpha->id]);

        Product::factory()->create([
            'company_id' => $companyAlpha->id,
            'barcode' => '8901234567890',
            'sku' => 'SKU-UNIQUE-1',
        ]);

        $alphaToken = $alphaAdmin->createToken('alpha')->plainTextToken;

        $this->withToken($alphaToken)->postJson('/api/products', [
            'name' => 'Duplicate Alpha Item',
            'barcode' => '8901234567890',
            'sku' => 'SKU-UNIQUE-1',
            'purchase_price' => 10,
            'selling_price' => 20,
            'stock_quantity' => 5,
            'gst_percent' => 18,
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['barcode', 'sku']);
    }

    public function test_same_barcode_and_sku_are_allowed_across_different_companies(): void
    {
        $companyAlpha = Company::factory()->create();
        $companyBeta = Company::factory()->create();
        $betaAdmin = User::factory()->admin()->create(['company_id' => $companyBeta->id]);

        Product::factory()->create([
            'company_id' => $companyAlpha->id,
            'barcode' => '8901234567890',
            'sku' => 'SKU-UNIQUE-1',
        ]);

        $betaToken = $betaAdmin->createToken('beta')->plainTextToken;

        $this->withToken($betaToken)->postJson('/api/products', [
            'name' => 'Allowed Beta Item',
            'barcode' => '8901234567890',
            'sku' => 'SKU-UNIQUE-1',
            'purchase_price' => 10,
            'selling_price' => 20,
            'stock_quantity' => 5,
            'gst_percent' => 18,
        ])->assertCreated();
    }

    public function test_product_multiple_images_upload_primary_switch_limit_and_delete(): void
    {
        $company = Company::factory()->create();
        $adminUser = User::factory()->admin()->create(['company_id' => $company->id]);
        $product = Product::factory()->create(['company_id' => $company->id]);

        $token = $adminUser->createToken('admin')->plainTextToken;
        $uploadDir = public_path('uploads/products/'.$company->id);

        try {
            $firstImage = UploadedFile::fake()->create('photo1.jpg', 100, 'image/jpeg');
            $secondImage = UploadedFile::fake()->create('photo2.png', 100, 'image/png');

            $uploadResponse = $this->withToken($token)->post("/api/products/{$product->id}/images", [
                'images' => [$firstImage, $secondImage],
            ], ['Accept' => 'application/json']);

            $uploadResponse
                ->assertCreated()
                ->assertJsonCount(2, 'product.images')
                ->assertJsonPath('product.images.0.is_primary', true);

            $images = $uploadResponse->json('product.images');
            $firstImageId = $images[0]['id'];
            $secondImageId = $images[1]['id'];

            // Switch primary image to the second uploaded photo.
            $this->withToken($token)
                ->patchJson("/api/products/{$product->id}/images/{$secondImageId}/primary")
                ->assertOk()
                ->assertJsonPath('product.images.0.id', $secondImageId)
                ->assertJsonPath('product.images.0.is_primary', true);

            // Attempting to upload 4 more (total 6 > 5 max) must be rejected.
            $extraFiles = [
                UploadedFile::fake()->create('p3.jpg', 50, 'image/jpeg'),
                UploadedFile::fake()->create('p4.jpg', 50, 'image/jpeg'),
                UploadedFile::fake()->create('p5.jpg', 50, 'image/jpeg'),
                UploadedFile::fake()->create('p6.jpg', 50, 'image/jpeg'),
            ];

            $this->withToken($token)->post("/api/products/{$product->id}/images", [
                'images' => $extraFiles,
            ], ['Accept' => 'application/json'])->assertUnprocessable();

            // Deleting primary promotes remaining image to primary.
            $this->withToken($token)
                ->deleteJson("/api/products/{$product->id}/images/{$secondImageId}")
                ->assertOk()
                ->assertJsonCount(1, 'product.images')
                ->assertJsonPath('product.images.0.id', $firstImageId)
                ->assertJsonPath('product.images.0.is_primary', true);
        } finally {
            if (File::isDirectory($uploadDir)) {
                File::deleteDirectory($uploadDir);
            }
        }
    }

    public function test_ca_is_blocked_from_uploading_product_images(): void
    {
        $company = Company::factory()->create();
        $caUser = User::factory()->create([
            'company_id' => $company->id,
            'role' => UserRole::CharteredAccountant,
        ]);
        $product = Product::factory()->create(['company_id' => $company->id]);
        $token = $caUser->createToken('ca')->plainTextToken;

        $this->withToken($token)->post("/api/products/{$product->id}/images", [
            'images' => [UploadedFile::fake()->create('blocked.jpg', 50, 'image/jpeg')],
        ], ['Accept' => 'application/json'])->assertForbidden();
    }
}
