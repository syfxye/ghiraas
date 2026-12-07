<?php

namespace App\Models;

use App\Models\Concerns\HasReviewStatus;
use Illuminate\Database\Eloquent\Model;

class Hadith extends Model
{
    use HasReviewStatus;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id', 'text', 'narrator', 'refs', 'source_label', 'source_url', 'grade', 'grader', 'disagreement',
        'excerpt', 'status', 'verification_date', 'reviewed_by',
    ];

    protected function casts(): array
    {
        return ['refs' => 'array', 'excerpt' => 'boolean', 'verification_date' => 'date:Y-m-d'];
    }

    public function toClient(): array
    {
        return [
            'id' => $this->id, 'text' => $this->text, 'narrator' => $this->narrator, 'refs' => $this->refs,
            'sourceLabel' => $this->source_label, 'sourceUrl' => $this->source_url, 'grade' => $this->grade,
            'grader' => $this->grader, 'disagreement' => $this->disagreement, 'excerpt' => $this->excerpt,
            'status' => $this->status, 'verificationDate' => $this->verification_date?->format('Y-m-d'), 'reviewedBy' => $this->reviewed_by,
        ];
    }
}
