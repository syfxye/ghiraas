<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ContentReview extends Model
{
    protected $fillable = ['entity', 'entity_id', 'from_status', 'to_status', 'reviewer_id', 'note'];
}
