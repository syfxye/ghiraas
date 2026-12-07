<?php

namespace App\Models;

use App\Models\Concerns\HasReviewStatus;
use Illuminate\Database\Eloquent\Model;

class DhikrItem extends Model
{
    use HasReviewStatus;

    public $incrementing = false;
    protected $keyType = 'string';
    protected string $statusColumn = 'review_status';

    protected $fillable = [
        'id', 'kind', 'title', 'text', 'quran_ref', 'category', 'counterable', 'meaning', 'virtue', 'hadith_ids',
        'prescribed_count', 'prescribed_time', 'conditions', 'virtue_tags', 'dua_categories', 'log_as',
        'review_status', 'scholarly_disagreement', 'verification_date',
    ];

    protected function casts(): array
    {
        return [
            'quran_ref' => 'array', 'hadith_ids' => 'array', 'prescribed_count' => 'array', 'virtue_tags' => 'array',
            'dua_categories' => 'array', 'counterable' => 'boolean', 'verification_date' => 'date:Y-m-d',
        ];
    }

    public function toClient(): array
    {
        return [
            'id' => $this->id, 'kind' => $this->kind, 'title' => $this->title, 'text' => $this->text, 'quranRef' => $this->quran_ref,
            'category' => $this->category, 'counterable' => $this->counterable, 'meaning' => $this->meaning, 'virtue' => $this->virtue,
            'hadithIds' => $this->hadith_ids, 'prescribedCount' => $this->prescribed_count, 'prescribedTime' => $this->prescribed_time,
            'conditions' => $this->conditions, 'virtueTags' => $this->virtue_tags, 'duaCategories' => $this->dua_categories,
            'logAs' => $this->log_as, 'reviewStatus' => $this->review_status, 'scholarlyDisagreement' => $this->scholarly_disagreement,
            'verificationDate' => $this->verification_date?->format('Y-m-d'),
        ];
    }
}
