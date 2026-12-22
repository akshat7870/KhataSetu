<?php

namespace App\Models\Scopes;

use App\Support\TenantContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

class CompanyScope implements Scope
{
    public function apply(Builder $builder, Model $model): void
    {
        $activeCompanyId = TenantContext::resolveActiveCompanyId();

        if ($activeCompanyId !== null) {
            $builder->where($model->qualifyColumn('company_id'), $activeCompanyId);
        }
    }
}
