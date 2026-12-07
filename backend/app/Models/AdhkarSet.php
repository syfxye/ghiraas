<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdhkarSet extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $fillable = ['id', 'title', 'time', 'icon', 'items'];

    protected function casts(): array
    {
        return ['items' => 'array'];
    }
}
