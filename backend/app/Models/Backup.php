<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Backup extends Model
{
    protected $fillable = ['user_id', 'payload', 'size'];
    protected $hidden = ['payload'];
}
